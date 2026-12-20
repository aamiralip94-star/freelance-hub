import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth, requireAdmin, optionalAuth } from '../middlewares/auth.js';
import { hasPermission } from '../utils/permissions.js';
import { isAdmin } from '../utils/security.js';
import {
  getProviderStatuses,
  updateAIConfig,
  generateAIImage,
  generateAIVideo,
} from '../services/ai-providers.service.js';
import {
  createConversation,
  listConversations,
  getConversationWithMessages,
  deleteConversation,
  sendChatMessage,
  listMemories,
  saveMemory,
  toggleMemory,
  deleteMemory,
  listBriefs,
  createBrief,
  generateBriefFromText,
  publishBrief,
  generateFullListing,
  assistMessage,
  handleSupportQuery,
  escalateToSupportTicket,
  createApprovalRequest,
  listApprovalRequests,
  reviewApprovalRequest,
} from '../services/ai-orchestrator.service.js';
import {
  listMyWebsites,
  getMyWebsite,
  getPublicWebsite,
  createWebsite,
  updateWebsite,
  undoWebsite,
  publishWebsite,
  aiEditWebsite,
  deleteWebsite,
} from '../services/ai-website.service.js';
import { generateReport, reportToCSV } from '../services/ai-bi.service.js';
import { executeAITool, TOOL_DEFINITIONS } from '../services/ai-tools.service.js';
import { logAIAudit, verifyAIAuditChain, logAIError, checkAIQuota } from '../services/ai-audit.service.js';
import {
  AIGeneratedAsset,
  AIWebsiteProject,
  AIAuditLog,
  AIErrorEvent,
  AIUsageRecord,
  AdAccount,
} from '../models/ai-os.js';
import { runPlatformGuardian } from '../services/guardian.service.js';
import { getPayPalConfig } from '../services/paypal-checkout.service.js';
import { isPayPalConfigured } from '../services/paypal.service.js';
import { localBrainChat, shouldSearchMarketplace } from '../services/ai-local-brain.service.js';
import { Gig, SellerProfile } from '../models/index.js';
import { EmailOutbox, AIJob } from '../models/platform.js';
import { cleanText } from '../utils/security.js';
import mongoose from 'mongoose';

const router = Router();
const EXPORTS_DIR = path.resolve(fileURLToPath(new URL('../../../exports/', import.meta.url)));

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: { message: 'AI rate limit reached; please wait a moment.' },
});

// ---------- Public Endpoints (No Secrets, No Private Data) ----------
router.get(
  '/status',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const statuses = await getProviderStatuses();
    res.json({
      built_in_ai_ready: true,
      text_ready: true,
      external_text_ready: statuses.text_ready && statuses.external_text_health === 'ready',
      external_text_health: statuses.external_text_health,
      image_ready: statuses.image_ready,
      video_ready: statuses.video_ready,
      active_text_provider: statuses.text_ready && statuses.external_text_health === 'ready' ? statuses.config.active_text_provider : 'freelancehub-local-ai',
      active_image_provider: statuses.config.active_image_provider,
      active_video_provider: statuses.config.active_video_provider,
      features: statuses.config.features,
      pricing_mode: statuses.config.pricing_mode,
      providers: Object.fromEntries(
        Object.entries(statuses.providers).map(([k, v]) => [k, { name: v.name, configured: v.configured, capabilities: v.capabilities }])
      ),
      authenticated: !!req.user,
    });
  })
);

router.get(
  '/registration-guide',
  asyncHandler(async (_req, res) => {
    res.json({
      notice: 'Never enter passwords, OTPs, or payment card numbers in AI chat. Always use the secure Register / Login pages.',
      buyer_steps: [
        'Create an account on /register with your email and a strong password.',
        'Verify your email using the OTP sent to your inbox.',
        'Browse gigs or use FreelanceHub AI Assistant (/assistant) to compare sellers and create a project brief.',
        'Pay securely through checkout with escrow protection.',
      ],
      seller_steps: [
        'Create and verify your account on /register.',
        'Complete Seller Verification (/verification) and submit your seller profile (optional LLC/LTD company details).',
        'Wait for admin approval before publishing paid services.',
        'Create listings manually or with AI inside /seller/create-gig, or launch your studio site in /seller/website.',
      ],
    });
  })
);

router.get(
  '/public/websites/:slug',
  asyncHandler(async (req, res) => {
    const data = await getPublicWebsite(req.params.slug);
    res.json(data);
  })
);

// Lightweight frontend error telemetry (sanitized, rate-limited)
router.post(
  '/telemetry/error',
  optionalAuth,
  rateLimit({ windowMs: 60 * 1000, max: 20 }),
  asyncHandler(async (req, res) => {
    const msg = String(req.body?.message || '').slice(0, 1000);
    if (!msg) return res.json({ recorded: false });
    await logAIError({
      source: 'frontend',
      severity: req.body?.severity === 'critical' ? 'critical' : 'medium',
      path: String(req.body?.path || '').slice(0, 200),
      message: msg,
      user_id: req.user?.id,
    });
    res.json({ recorded: true });
  })
);

// Public Guest AI Chat — strictly read-only published catalog & policies, zero private data
router.post(
  '/guest-chat',
  rateLimit({ windowMs: 60 * 1000, max: 60, message: { message: 'Please wait a moment before sending another message.' } }),
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || '').trim().slice(0, 2000);
    if (!content) throw new ApiError('Message content is required', 400);
    const lower = content.toLowerCase();
    const lang = /[\u0600-\u06FF]/.test(content)
      ? 'ur'
      : /\b(kya|hai|hain|mera|meri|kaise|kitne|chahiye|batao|karo|nahi|banao|dikhao|dhundo|paise|sab|kamai)\b/i.test(content)
        ? 'roman_ur'
        : 'en';

    const toolCalls = [];
    if (shouldSearchMarketplace(lower)) {
      const qMatch = /(vtuber|live2d|logo|react|node|shopify|wordpress|website|web|seo|marketing|brand|illustration|video|edit|writing|audio|voice|flutter|python|ai)/i.exec(lower)?.[0];
      const filter = { status: { $in: ['published', 'featured'] } };
      if (qMatch) {
        const safeRx = qMatch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { title: { $regex: safeRx, $options: 'i' } },
          { description: { $regex: safeRx, $options: 'i' } },
          { tags: { $regex: safeRx, $options: 'i' } },
        ];
      }
      let gigs = await Gig.find(filter).sort({ total_orders: -1, rating_average: -1 }).limit(6).select('title packages rating_average').lean();
      let summary = 'Public published listings';
      if (!gigs.length && filter.$or) {
        gigs = await Gig.find({ status: { $in: ['published', 'featured'] } }).sort({ total_orders: -1, rating_average: -1 }).limit(6).select('title packages rating_average').lean();
        summary = 'No exact keyword match; showing top published listings';
      }
      toolCalls.push({
        tool: 'search_marketplace_gigs',
        status: 'ok',
        result_summary: summary,
        data: gigs.map((g) => ({
          title: g.title,
          packages: g.packages,
          rating: g.rating_average || 0,
          url: `/gig/${g._id}`,
        })),
      });
      if (/(best|top|recommend|compare|suggest)/.test(lower)) {
        const sellers = await SellerProfile.find({ status: 'approved' }).sort({ total_orders: -1, rating_average: -1 }).limit(4).select('display_name level rating_average total_orders is_verified').lean();
        toolCalls.push({
          tool: 'compare_sellers',
          status: 'ok',
          result_summary: 'Public approved sellers',
          data: sellers.map((s) => ({
            display_name: s.display_name,
            level: s.level || 'new',
            rating: s.rating_average || 0,
            total_orders: s.total_orders || 0,
            is_verified: !!s.is_verified,
            profile_url: `/seller-profile/${s._id}`,
          })),
        });
      }
    }

    const answer = localBrainChat({ message: content, toolCalls, user: null, lang });
    res.json({
      assistant_message: {
        role: 'assistant',
        content: answer,
        provider: 'freelancehub-local-ai',
        model: 'built-in-v1',
      },
      provider_status: 'built_in_active',
      guest: true,
    });
  })
);

// ---------- Authenticated User AI OS Routes ----------
router.use(requireAuth);
router.use(aiLimiter);

// Conversations & Master Chat
router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    res.json(await listConversations(req.user, { mode: req.query.mode }));
  })
);
router.post(
  '/conversations',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createConversation(req.user, req.body || {}));
  })
);
router.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    res.json(await getConversationWithMessages(req.params.id, req.user));
  })
);
router.delete(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    res.json(await deleteConversation(req.params.id, req.user));
  })
);
router.post(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    res.json(await sendChatMessage(req.user, req.params.id, req.body || {}));
  })
);
router.post(
  '/chat',
  asyncHandler(async (req, res) => {
    res.json(await sendChatMessage(req.user, req.body?.conversation_id || null, req.body || {}));
  })
);

// Memory with privacy controls
router.get(
  '/memory',
  asyncHandler(async (req, res) => {
    res.json(await listMemories(req.user));
  })
);
router.post(
  '/memory',
  asyncHandler(async (req, res) => {
    res.status(201).json(await saveMemory(req.user, req.body || {}));
  })
);
router.patch(
  '/memory/:id',
  asyncHandler(async (req, res) => {
    res.json(await toggleMemory(req.user, req.params.id, req.body?.enabled));
  })
);
router.delete(
  '/memory/:id',
  asyncHandler(async (req, res) => {
    res.json(await deleteMemory(req.user, req.params.id));
  })
);

// Buyer Project Briefs
router.get(
  '/briefs',
  asyncHandler(async (req, res) => {
    res.json(await listBriefs(req.user));
  })
);
router.post(
  '/briefs',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createBrief(req.user, req.body || {}));
  })
);
router.post(
  '/briefs/generate',
  asyncHandler(async (req, res) => {
    res.status(201).json(await generateBriefFromText(req.user, req.body || {}));
  })
);
router.post(
  '/briefs/:id/publish',
  asyncHandler(async (req, res) => {
    res.json(await publishBrief(req.user, req.params.id));
  })
);

// Seller AI Listing Generator
router.post(
  '/listings/generate',
  asyncHandler(async (req, res) => {
    res.json(await generateFullListing(req.user, req.body || {}));
  })
);

// Creative Studio (Image / Video / Assets)
router.get(
  '/assets',
  asyncHandler(async (req, res) => {
    const filter = isAdmin(req.user) && req.query.all === 'true' ? {} : { user_id: String(req.user.id) };
    res.json(await AIGeneratedAsset.find(filter).sort({ createdAt: -1 }).limit(60).lean());
  })
);
router.post(
  '/assets/image',
  asyncHandler(async (req, res) => {
    await checkAIQuota(req.user, 'image');
    const out = await generateAIImage({
      userId: req.user.id,
      prompt: req.body?.prompt,
      size: ['1024x1024', '1536x1024', '1024x1536'].includes(req.body?.size) ? req.body.size : '1024x1024',
      linkedGigId: req.body?.linked_gig_id || null,
      requestKey: req.body?.request_key ? `${req.user.id}:${String(req.body.request_key).slice(0, 100)}` : null,
    });
    await logAIAudit({ actor: req.user, action: 'image_generated', module: 'creative_studio', target_type: 'AIGeneratedAsset', target_id: out.id, summary: `Generated image via ${out.provider}` });
    res.status(201).json(out);
  })
);
router.post(
  '/assets/video',
  asyncHandler(async (req, res) => {
    await checkAIQuota(req.user, 'video');
    const out = await generateAIVideo({
      userId: req.user.id,
      prompt: req.body?.prompt,
      imageUrl: req.body?.image_url || null,
      requestKey: req.body?.request_key ? `${req.user.id}:${String(req.body.request_key).slice(0, 100)}` : null,
    });
    await logAIAudit({ actor: req.user, action: 'video_generated', module: 'creative_studio', target_type: 'AIGeneratedAsset', target_id: out.id, summary: `Requested video via ${out.provider}` });
    res.status(201).json(out);
  })
);
router.delete(
  '/assets/:id',
  asyncHandler(async (req, res) => {
    const asset = await AIGeneratedAsset.findById(req.params.id);
    if (!asset) throw new ApiError('Asset not found', 404);
    if (asset.user_id !== String(req.user.id) && !isAdmin(req.user)) throw new ApiError('Access denied', 403);
    await AIGeneratedAsset.deleteOne({ _id: asset._id });
    res.json({ deleted: true });
  })
);

// Seller AI Website Studio (isolated per seller)
router.get(
  '/websites',
  asyncHandler(async (req, res) => {
    res.json(await listMyWebsites(req.user));
  })
);
router.post(
  '/websites',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createWebsite(req.user, req.body || {}));
  })
);
router.get(
  '/websites/:id',
  asyncHandler(async (req, res) => {
    res.json(await getMyWebsite(req.user, req.params.id));
  })
);
router.put(
  '/websites/:id',
  asyncHandler(async (req, res) => {
    res.json(await updateWebsite(req.user, req.params.id, req.body || {}));
  })
);
router.post(
  '/websites/:id/ai-edit',
  asyncHandler(async (req, res) => {
    res.json(await aiEditWebsite(req.user, req.params.id, req.body?.instruction));
  })
);
router.post(
  '/websites/:id/publish',
  asyncHandler(async (req, res) => {
    res.json(await publishWebsite(req.user, req.params.id, req.body?.publish !== false));
  })
);
router.post(
  '/websites/:id/undo',
  asyncHandler(async (req, res) => {
    res.json(await undoWebsite(req.user, req.params.id));
  })
);
router.delete(
  '/websites/:id',
  asyncHandler(async (req, res) => {
    res.json(await deleteWebsite(req.user, req.params.id));
  })
);

// Messaging & Support AI Assistants
router.post(
  '/messaging/assist',
  asyncHandler(async (req, res) => {
    res.json(await assistMessage(req.user, req.body || {}));
  })
);
router.post(
  '/support/ask',
  asyncHandler(async (req, res) => {
    res.json(await handleSupportQuery(req.user, req.body || {}));
  })
);
router.post(
  '/support/escalate',
  asyncHandler(async (req, res) => {
    res.status(201).json(await escalateToSupportTicket(req.user, req.body || {}));
  })
);

// Scoped tool execution for authenticated non-admin tools
router.get(
  '/tools',
  asyncHandler(async (req, res) => {
    const allowed = Object.entries(TOOL_DEFINITIONS)
      .filter(([, def]) => !def.admin || hasPermission(req.user, def.capability))
      .map(([name, def]) => ({ name, description: def.description, admin: !!def.admin, capability: def.capability || null }));
    res.json(allowed);
  })
);

// ---------- Payment, PayPal & Pakistani Withdrawal Readiness (Booleans Only — Zero Secrets) ----------
router.get(
  '/payment-readiness',
  asyncHandler(async (_req, res) => {
    const paypalCheckout = getPayPalConfig();
    const paypalPayoutsConfigured = await isPayPalConfigured();
    res.json({
      customer_currency: 'USD',
      paypal_checkout: {
        enabled: paypalCheckout.enabled,
        environment: paypalCheckout.environment,
        credentials_present: !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
        webhook_configured: !!process.env.PAYPAL_WEBHOOK_ID,
        required_env: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_CHECKOUT_ENABLED=true', 'PAYPAL_ENV=sandbox|live', 'PAYPAL_WEBHOOK_ID'],
      },
      paypal_payouts: {
        configured: paypalPayoutsConfigured,
        note: 'PayPal payouts are blocked for Pakistan accounts; use Pakistani bank IBAN / Raast / mobile wallets instead.',
      },
      stripe_checkout: {
        enabled: !!process.env.STRIPE_SECRET_KEY,
        publishable_key_set: !!process.env.STRIPE_PUBLISHABLE_KEY,
        webhook_configured: !!process.env.STRIPE_WEBHOOK_SECRET,
        required_env: ['STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET'],
      },
      pakistan_withdrawal_methods: ['bank_transfer', 'raast', 'jazzcash', 'easypaisa', 'sadapay', 'nayapay', 'wise', 'manual'],
      pci_card_rule: 'Raw 16-digit debit/credit card numbers are blocked. Pakistani sellers withdraw via Debit Card-linked IBAN (PK...), Bank Name + Account Title, Raast ID, JazzCash, EasyPaisa, SadaPay, NayaPay, or Wise.',
      marketing_live_api: {
        enabled: process.env.MARKETING_PROVIDER_ENABLED === 'true',
        meta_token_present: !!process.env.META_ACCESS_TOKEN,
        tiktok_token_present: !!process.env.TIKTOK_ACCESS_TOKEN,
        required_env: ['MARKETING_PROVIDER_ENABLED=true', 'META_ACCESS_TOKEN', 'META_ACCOUNT_CURRENCY=USD', 'TIKTOK_ACCESS_TOKEN', 'TIKTOK_ACCOUNT_CURRENCY=USD'],
      },
    });
  })
);

// ---------- User & Owner Own Ad Accounts (Metadata Only — Zero Tokens Stored) ----------
const AD_SECRET_BLOCK_RE = /\b(EAAG|EAA[A-Za-z0-9]{15,}|bearer\s|access[_ -]?token|client[_ -]?secret|api[_ -]?key|sk-[a-z0-9_-]{12,}|password|otp)\b/i;

router.get(
  '/ad-accounts',
  asyncHandler(async (req, res) => {
    const filter = req.user.is_owner && req.query.all === 'true' ? {} : { user_id: String(req.user.id) };
    const accounts = await AdAccount.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    res.json(accounts);
  })
);

router.post(
  '/ad-accounts',
  asyncHandler(async (req, res) => {
    const platform = String(req.body?.platform || '').toLowerCase();
    if (!['meta', 'tiktok', 'google'].includes(platform)) {
      throw new ApiError('Platform must be meta, tiktok, or google', 400);
    }
    const label = cleanText(req.body?.label || '').slice(0, 120);
    const accountId = String(req.body?.account_id || '').trim().replace(/\s+/g, '');
    const rawNotes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const notes = rawNotes ? cleanText(rawNotes).slice(0, 500) : '';
    const currency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 10) || 'USD';

    if (!label || !accountId) {
      throw new ApiError('Ad account label and account ID are required', 400);
    }
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(accountId)) {
      throw new ApiError('Account ID must contain only letters, numbers, dashes, or underscores', 400);
    }
    if (AD_SECRET_BLOCK_RE.test(label) || AD_SECRET_BLOCK_RE.test(notes) || AD_SECRET_BLOCK_RE.test(accountId)) {
      throw new ApiError('Do not paste access tokens, API keys, secrets, or passwords into Ad Account fields. Only store your public Ad Account ID.', 400);
    }

    const ownerType = req.user.is_owner ? 'owner' : 'seller';
    const doc = await AdAccount.findOneAndUpdate(
      { user_id: String(req.user.id), platform, account_id: accountId },
      {
        $set: {
          owner_type: ownerType,
          label,
          currency,
          notes,
          status: 'saved',
        },
      },
      { upsert: true, new: true, runValidators: true }
    ).lean();

    await logAIAudit({
      actor: req.user,
      action: 'ad_account_saved',
      module: 'ad_accounts',
      target_type: 'AdAccount',
      target_id: doc._id,
      summary: `Saved ${ownerType} ${platform} ad account (${accountId})`,
    });

    res.status(201).json(doc);
  })
);

router.delete(
  '/ad-accounts/:id',
  asyncHandler(async (req, res) => {
    const doc = await AdAccount.findById(req.params.id);
    if (!doc) throw new ApiError('Ad account not found', 404);
    if (doc.user_id !== String(req.user.id) && !req.user.is_owner) {
      throw new ApiError('Access denied: cannot delete another user ad account', 403);
    }
    await AdAccount.deleteOne({ _id: doc._id });
    await logAIAudit({
      actor: req.user,
      action: 'ad_account_deleted',
      module: 'ad_accounts',
      target_type: 'AdAccount',
      target_id: doc._id,
      summary: `Deleted ${doc.platform} ad account (${doc.account_id})`,
    });
    res.json({ deleted: true });
  })
);

// ---------- Owner & Admin Command Centre ----------
router.use('/admin', requireAdmin);

router.get(
  '/admin/overview',
  asyncHandler(async (req, res) => {
    const overview = await executeAITool('admin_platform_overview', {}, req.user);
    res.json(overview);
  })
);

router.post(
  '/admin/tools/:name',
  asyncHandler(async (req, res) => {
    const data = await executeAITool(req.params.name, req.body || {}, req.user);
    res.json({ tool: req.params.name, data });
  })
);

// Human Approval Queue
router.get(
  '/admin/approvals',
  asyncHandler(async (req, res) => {
    res.json(await listApprovalRequests(req.user, { status: req.query.status }));
  })
);
router.post(
  '/admin/approvals',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createApprovalRequest(req.user, req.body || {}));
  })
);
router.post(
  '/admin/approvals/:id/review',
  asyncHandler(async (req, res) => {
    res.json(await reviewApprovalRequest(req.user, req.params.id, req.body || {}));
  })
);

// Provider & Feature Config — NEVER accepts or returns API keys!
router.get(
  '/admin/config',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'settings') && !req.user.is_owner) {
      throw new ApiError('Settings permission required', 403);
    }
    const statuses = await getProviderStatuses();
    res.json({ ...statuses, built_in_ai_ready: true, external_text_ready: statuses.text_ready });
  })
);
router.put(
  '/admin/config',
  asyncHandler(async (req, res) => {
    if (!req.user.is_owner) throw new ApiError('Only the platform Owner can update AI OS configuration', 403);
    const updated = await updateAIConfig(req.body || {}, req.user.id);
    await logAIAudit({
      actor: req.user,
      action: 'ai_config_updated',
      module: 'ai_config',
      summary: `Updated AI config (text: ${updated.active_text_provider}, image: ${updated.active_image_provider}, pricing: ${updated.pricing_mode})`,
    });
    res.json(await getProviderStatuses());
  })
);

// Business Intelligence Reports (JSON or CSV)
router.get(
  '/admin/reports/:type',
  asyncHandler(async (req, res) => {
    const report = await generateReport(req.user, req.params.type);
    if (req.query.format === 'csv') {
      const csv = reportToCSV(report.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="freelancehub-${req.params.type}-report.csv"`);
      return res.send(csv);
    }
    res.json(report);
  })
);

// Technical Health Monitor & Error Telemetry
router.get(
  '/admin/health',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'security') && !req.user.is_owner) {
      throw new ApiError('Security/monitoring permission required', 403);
    }
    const [guardian, statuses, errorsCount, reconJobs, failedEmails, usageToday] = await Promise.all([
      runPlatformGuardian({ autoFix: false }),
      getProviderStatuses(),
      AIErrorEvent.countDocuments({ resolved: false }),
      AIJob.countDocuments({ status: 'reconciliation_required' }),
      EmailOutbox.countDocuments({ status: 'failed' }),
      AIUsageRecord.countDocuments({ day_key: new Date().toISOString().slice(0, 10) }),
    ]);
    res.json({
      checked_at: new Date().toISOString(),
      database_state: mongoose.connection.readyState === 1 ? 'connected' : 'degraded',
      guardian,
      providers: {
        text_ready: statuses.text_ready,
        image_ready: statuses.image_ready,
        video_ready: statuses.video_ready,
        details: Object.fromEntries(
          Object.entries(statuses.providers).map(([k, v]) => [k, { name: v.name, configured: v.configured, required_env: v.required_env }])
        ),
      },
      unresolved_errors: errorsCount,
      ai_jobs_needing_reconciliation: reconJobs,
      failed_emails: failedEmails,
      ai_requests_today: usageToday,
      socket_enabled: true,
    });
  })
);

router.get(
  '/admin/errors',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'security') && !req.user.is_owner) {
      throw new ApiError('Security permission required', 403);
    }
    const filter = req.query.resolved === 'true' ? {} : { resolved: false };
    res.json(await AIErrorEvent.find(filter).sort({ createdAt: -1 }).limit(100).lean());
  })
);

router.post(
  '/admin/errors/:id/resolve',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'security') && !req.user.is_owner) {
      throw new ApiError('Security permission required', 403);
    }
    const doc = await AIErrorEvent.findByIdAndUpdate(req.params.id, { $set: { resolved: true } }, { new: true }).lean();
    if (!doc) throw new ApiError('Error event not found', 404);
    await logAIAudit({ actor: req.user, action: 'error_resolved', module: 'health_monitor', target_type: 'AIErrorEvent', target_id: doc._id, summary: `Resolved error: ${doc.message.slice(0, 100)}` });
    res.json(doc);
  })
);

// Immutable Hash-Chained Audit Log
router.get(
  '/admin/audit',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'security') && !req.user.is_owner) {
      throw new ApiError('Security permission required', 403);
    }
    res.json(await AIAuditLog.find().sort({ seq: -1 }).limit(200).lean());
  })
);
router.get(
  '/admin/audit/verify',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'security') && !req.user.is_owner) {
      throw new ApiError('Security permission required', 403);
    }
    res.json(await verifyAIAuditChain(1000));
  })
);

// Usage & Monitoring
router.get(
  '/admin/usage',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'overview') && !req.user.is_owner) {
      throw new ApiError('Overview permission required', 403);
    }
    const [recent, byProvider] = await Promise.all([
      AIUsageRecord.find().sort({ createdAt: -1 }).limit(100).lean(),
      AIUsageRecord.aggregate([
        { $group: { _id: { provider: '$provider', status: '$status' }, count: { $sum: 1 }, avg_ms: { $avg: '$duration_ms' } } },
      ]),
    ]);
    res.json({ recent, by_provider: byProvider });
  })
);

router.get(
  '/admin/websites',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'catalog') && !req.user.is_owner) {
      throw new ApiError('Catalog permission required', 403);
    }
    res.json(await AIWebsiteProject.find().sort({ updatedAt: -1 }).limit(100).lean());
  })
);

router.get(
  '/admin/assets',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req.user, 'catalog') && !req.user.is_owner) {
      throw new ApiError('Catalog permission required', 403);
    }
    res.json(await AIGeneratedAsset.find().sort({ createdAt: -1 }).limit(100).lean());
  })
);

// Clean ZIP Export Downloads (Owner Only, Path-Traversal Safe)
const ALLOWED_ZIPS = {
  'ai-zip': 'freelancehub-ai-module.zip',
  'platform-zip': 'freelancehub-complete.zip',
};
router.get(
  '/admin/exports/:kind',
  asyncHandler(async (req, res) => {
    if (!req.user.is_owner) {
      throw new ApiError('Only the platform Owner can download source ZIP exports', 403);
    }
    const filename = ALLOWED_ZIPS[req.params.kind];
    if (!filename) throw new ApiError('Unknown export package', 404);
    const fullPath = path.resolve(EXPORTS_DIR, filename);
    if (!fullPath.startsWith(EXPORTS_DIR + path.sep) || !fs.existsSync(fullPath)) {
      throw new ApiError('Export archive has not been generated yet. Run python3 scripts/build-zips.py on the server.', 404);
    }
    await logAIAudit({ actor: req.user, action: 'zip_export_downloaded', module: 'exports', summary: `Downloaded ${filename}` });
    res.download(fullPath, filename);
  })
);

export default router;
