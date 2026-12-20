import { RiskCase } from '../models/platform.js';
import { getIO } from '../socket/index.js';
import { logAIAudit } from './ai-audit.service.js';

const RULES = [
  {
    id: 'off_platform_contact',
    severity: 'medium',
    regex: /\b(whatsapp|telegram|signal app|wechat|snapchat|dm me on|text me at|call me at|\+?\d{10,13})\b/i,
    summary: 'Possible attempt to move conversation off FreelanceHub (requires human review)',
  },
  {
    id: 'off_platform_payment',
    severity: 'high',
    regex: /\b(pay outside|direct bank|wire transfer|western union|moneygram|pay via zelle|cashapp|venmo|crypto wallet|usdt|bitcoin|jazzcash direct|easypaisa direct|avoid fees|bypass escrow)\b/i,
    summary: 'Possible off-platform payment or escrow circumvention request (allegation pending human review)',
  },
  {
    id: 'credential_phishing',
    severity: 'high',
    regex: /\b(send (me )?your password|share (your )?otp|login details|credit card number|cvv|verify your account at|click here to claim|free nitro|urgent refund link)\b/i,
    summary: 'Possible phishing or credential-harvesting language detected (requires human review)',
  },
  {
    id: 'fake_review_solicitation',
    severity: 'medium',
    regex: /\b(buy 5[- ]star|fake review|pay for review|review exchange|leave 5 stars for refund)\b/i,
    summary: 'Possible review manipulation language detected (requires human review)',
  },
];

export function evaluateMessageRisk(content) {
  const text = String(content || '');
  const matched = [];
  for (const rule of RULES) {
    if (rule.regex.test(text)) {
      matched.push({ id: rule.id, severity: rule.severity, summary: rule.summary });
    }
  }
  if (!matched.length) return null;
  const highest = matched.some((m) => m.severity === 'high') ? 'high' : 'medium';
  return { severity: highest, rules: matched };
}

export async function inspectMessageForScamAsync({ message, conversation, sender }) {
  try {
    const risk = evaluateMessageRisk(message?.content);
    if (!risk) return null;

    const bucket = new Date().toISOString().slice(0, 13); // dedupe per hour per conversation + rule
    const dedupeKey = `rt-scam:${conversation?._id || message?.conversation_id}:${risk.rules.map((r) => r.id).sort().join('+')}:${bucket}`;
    const summary = `${risk.rules.map((r) => r.summary).join(' | ')}`;
    const excerpt = String(message?.content || '').slice(0, 500);

    const riskCase = await RiskCase.findOneAndUpdate(
      { dedupe_key: dedupeKey },
      {
        $setOnInsert: {
          dedupe_key: dedupeKey,
          source: 'rules',
          severity: risk.severity,
          user_id: String(sender?.id || message?.sender_id || ''),
          conversation_id: String(conversation?._id || message?.conversation_id || ''),
          message_ids: [String(message?._id || message?.id || '')].filter(Boolean),
          summary,
          evidence: [excerpt],
          status: 'open',
        },
      },
      { upsert: true, new: true }
    ).lean();

    // Real-time alert to connected admins only — NEVER auto-ban or message the accused user
    const io = getIO();
    if (io) {
      io.to('admins').emit('security_alert', {
        id: String(riskCase._id),
        severity: riskCase.severity,
        source: riskCase.source,
        summary: riskCase.summary,
        conversation_id: riskCase.conversation_id,
        user_id: riskCase.user_id,
        created_at: riskCase.createdAt,
        note: 'Flagged automatically for human review — no automated ban or accusation was sent.',
      });
    }

    await logAIAudit({
      actor: { id: 'scam_guardian', role: 'system' },
      action: 'scam_alert_flagged',
      module: 'scam_guardian',
      target_type: 'RiskCase',
      target_id: riskCase._id,
      summary: `Flagged ${risk.severity} risk in conversation ${riskCase.conversation_id}`,
      metadata: { rules: risk.rules.map((r) => r.id) },
    });

    return riskCase;
  } catch {
    return null;
  }
}
