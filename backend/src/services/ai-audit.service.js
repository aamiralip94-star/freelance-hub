import { createHash } from 'node:crypto';
import { AIAuditLog, AIErrorEvent, AIUsageRecord, AIProviderConfig } from '../models/ai-os.js';
import { ApiError } from '../utils/apiError.js';

let auditChainQueue = Promise.resolve();

export async function logAIAudit({
  actor,
  action,
  module = 'ai_os',
  target_type = null,
  target_id = null,
  summary = '',
  metadata = {},
}) {
  const actorId = String(actor?.id || actor?._id || actor || 'system');
  const actorRole = actor?.is_owner ? 'owner' : actor?.role || 'system';
  // Serialize hash-chain appends to maintain strict link ordering
  auditChainQueue = auditChainQueue
    .then(async () => {
      const last = await AIAuditLog.findOne().sort({ seq: -1 }).lean();
      const seq = (last?.seq || 0) + 1;
      const prev_hash = last?.entry_hash || 'GENESIS';
      const payload = JSON.stringify({
        seq,
        actorId,
        actorRole,
        action,
        module,
        target_type,
        target_id: target_id ? String(target_id) : null,
        summary: String(summary || '').slice(0, 1000),
        prev_hash,
      });
      const entry_hash = createHash('sha256').update(payload).digest('hex');
      await AIAuditLog.create({
        seq,
        actor_id: actorId,
        actor_role: actorRole,
        action,
        module,
        target_type,
        target_id: target_id ? String(target_id) : null,
        summary: String(summary || '').slice(0, 1000),
        metadata,
        prev_hash,
        entry_hash,
      });
    })
    .catch((err) => {
      console.error('AIAuditLog write failed:', err.message);
    });
  return auditChainQueue;
}

export async function verifyAIAuditChain(limit = 500) {
  const rows = await AIAuditLog.find().sort({ seq: 1 }).limit(limit).lean();
  let expectedPrev = 'GENESIS';
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, brokenAtSeq: row.seq, checked: rows.length };
    }
    const payload = JSON.stringify({
      seq: row.seq,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      action: row.action,
      module: row.module,
      target_type: row.target_type,
      target_id: row.target_id,
      summary: row.summary,
      prev_hash: row.prev_hash,
    });
    const recomputed = createHash('sha256').update(payload).digest('hex');
    if (recomputed !== row.entry_hash) {
      return { valid: false, brokenAtSeq: row.seq, checked: rows.length };
    }
    expectedPrev = row.entry_hash;
  }
  return { valid: true, checked: rows.length, latestSeq: rows.at(-1)?.seq || 0 };
}

export async function logAIError({
  source = 'backend',
  severity = 'medium',
  method,
  path,
  status_code,
  message,
  user_id,
  metadata = {},
}) {
  try {
    const safeMsg = String(message || 'Unknown error').slice(0, 2000);
    await AIErrorEvent.create({
      source,
      severity,
      method,
      path: path ? String(path).slice(0, 300) : undefined,
      status_code,
      message: safeMsg,
      user_id: user_id ? String(user_id) : undefined,
      metadata,
    });
  } catch {
    // Never let telemetry crash request flow
  }
}

export const todayKey = () => new Date().toISOString().slice(0, 10);

export async function recordAIUsage({
  user_id,
  provider,
  model = '',
  task,
  status = 'success',
  tokens_in = 0,
  tokens_out = 0,
  cost_cents = 0,
  duration_ms = 0,
}) {
  try {
    await AIUsageRecord.create({
      user_id: String(user_id),
      provider: String(provider || 'unknown'),
      model: String(model || ''),
      task: String(task || 'unknown'),
      status,
      tokens_in,
      tokens_out,
      cost_cents,
      duration_ms,
      day_key: todayKey(),
    });
  } catch {
    // Non-fatal
  }
}

export async function checkAIQuota(user, kind = 'text') {
  if (!user) throw new ApiError('Authentication required', 401);
  if (user.role === 'admin' && user.is_owner) return { allowed: true, remaining: 999999 };
  const cfg = (await AIProviderConfig.findOne({ key: 'global' }).lean()) || {};
  const limit =
    kind === 'image'
      ? cfg.daily_image_quota ?? 20
      : kind === 'video'
        ? cfg.daily_video_quota ?? 5
        : cfg.daily_text_quota ?? 100;
  const tasks =
    kind === 'image'
      ? ['image']
      : kind === 'video'
        ? ['video']
        : ['chat', 'assistant', 'listing', 'storefront', 'website', 'marketing', 'messaging', 'support', 'report'];
  const used = await AIUsageRecord.countDocuments({
    user_id: String(user.id),
    day_key: todayKey(),
    task: { $in: tasks },
    status: 'success',
  });
  if (used >= limit) {
    throw new ApiError(`Daily AI ${kind} quota reached (${limit}/day). Try again tomorrow or contact admin.`, 429);
  }
  return { allowed: true, remaining: limit - used, used, limit };
}
