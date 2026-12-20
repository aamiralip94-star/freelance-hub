import {
  User,
  SellerProfile,
  BuyerProfile,
  Category,
  Gig,
  Order,
  Wallet,
  Transaction,
  Payment,
  PaymentAttempt,
  Withdrawal,
  Review,
  Dispute,
  Conversation,
  Notification,
  PlatformSettings,
  SupportTicket,
  ActivityLog,
} from '../models/index.js';
import {
  CompanyApplication,
  Report,
  RiskCase,
  Storefront,
  MarketingCampaign,
  AIJob,
  EmailOutbox,
  PlatformRevenue,
} from '../models/platform.js';
import {
  AIWebsiteProject,
  AIGeneratedAsset,
  AIApprovalRequest,
  AIErrorEvent,
} from '../models/ai-os.js';
import { hasPermission } from '../utils/permissions.js';
import { isAdmin } from '../utils/security.js';
import { shouldSearchMarketplace } from './ai-local-brain.service.js';
import { ApiError } from '../utils/apiError.js';
import { runPlatformGuardian } from './guardian.service.js';
import { getProviderStatuses } from './ai-providers.service.js';
import { logAIAudit } from './ai-audit.service.js';

const escapeRegex = (s) => String(s || '').slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const PLATFORM_POLICIES = `FreelanceHub Official Policies:
- Commission: Default 5% platform commission on seller earnings (owner can configure 0%-50% globally or per seller).
- Service fee: Default 5% buyer service fee on checkout.
- Checkout & Escrow: All payments require verified server confirmation (wallet balance, Stripe, or PayPal). Seller earnings stay locked in escrow until the buyer approves delivery or admin resolves a dispute.
- Refunds: Default refund destination is the buyer's FreelanceHub wallet. Original-provider refunds depend on Stripe/PayPal processing. Released orders require admin reconciliation.
- Withdrawals: Minimum withdrawal configured by platform (default $10). Requests are reviewed by admin before settlement; payouts are never released automatically by AI.
- Seller Requirements: Verified email, identity verification (Stripe Identity when configured), optional approved company (LLC/LTD) registration, and admin approval before selling.
- Safety & Privacy: Never share passwords, OTPs, card numbers, or CVV in chat. Off-platform payment requests are flagged for human review — AI flags are allegations, never automatic bans.
- AI Governance: AI can read authorized data, draft content, analyze metrics, and submit sensitive proposals to the Human Approval Queue. AI cannot directly transfer money, approve payouts, refund orders, suspend accounts, or change admin permissions without explicit owner confirmation.`;

export const TOOL_DEFINITIONS = {
  // Public / Buyer / Authenticated tools
  search_marketplace_gigs: { auth: true, description: 'Search published FreelanceHub listings by query, category, or max budget' },
  compare_sellers: { auth: true, description: 'Compare approved sellers based on real ratings, completed orders, and packages' },
  get_platform_policies: { auth: true, description: 'Read current FreelanceHub rules, fees, escrow, refund, and verification policies' },
  get_my_orders: { auth: true, description: 'Retrieve the signed-in user orders' },
  get_my_wallet: { auth: true, description: 'Retrieve the signed-in user wallet balances' },
  get_my_notifications: { auth: true, description: 'Retrieve the signed-in user recent notifications' },

  // Seller tools
  get_my_seller_analytics: { auth: true, sellerOnly: true, description: 'Analyze real orders, earnings, ratings, and listings for this seller' },
  get_my_listings: { auth: true, sellerOnly: true, description: 'List all gigs owned by this seller' },
  get_my_withdrawals: { auth: true, sellerOnly: true, description: 'List withdrawal requests for this seller' },

  // Owner / Admin tools — strictly capability gated
  admin_platform_overview: { admin: true, capability: 'overview', description: 'Complete real-time counts across all FreelanceHub modules' },
  admin_sellers_registered: { admin: true, capability: 'users', description: 'Count actual seller registrations by timeframe (today, week, month, total)' },
  admin_top_sellers: { admin: true, capability: 'finance', description: 'Rank sellers by actual completed orders and earnings' },
  admin_pending_withdrawals: { admin: true, capability: 'finance', description: 'Fetch real pending withdrawal requests' },
  admin_pending_verifications: { admin: true, capability: 'approvals', description: 'Fetch pending seller profiles and company applications' },
  admin_payment_failures: { admin: true, capability: 'finance', description: 'Fetch failed payments, failed attempts, and refund-pending orders' },
  admin_unusual_orders: { admin: true, capability: 'finance', description: 'Inspect disputed, stuck-escrow, or high-value orders' },
  admin_disputes_and_reports: { admin: true, capability: 'cases', description: 'Fetch open disputes, customer reports, and support tickets' },
  admin_security_risks: { admin: true, capability: 'security', description: 'Fetch open RiskCase alerts and flagged suspicious behavior' },
  admin_revenue_and_commission: { admin: true, capability: 'finance', description: 'Actual sales today/7d/30d, platform commission, and fee settings' },
  admin_system_health: { admin: true, capability: 'security', description: 'Run Guardian health check, error events, API/DB status, provider readiness' },
};

export async function executeAITool(name, args = {}, user) {
  const def = TOOL_DEFINITIONS[name];
  if (!def) throw new ApiError(`Unknown AI tool: ${name}`, 404);
  if (def.auth && !user) throw new ApiError('Authentication required', 401);
  if (def.sellerOnly && !isAdmin(user)) {
    const isSeller = await SellerProfile.exists({ user_id: user.id });
    if (!isSeller) throw new ApiError('Seller profile required for this tool', 403);
  }
  if (def.admin && !hasPermission(user, def.capability)) {
    await logAIAudit({
      actor: user,
      action: 'tool_access_denied',
      module: 'ai_tools',
      summary: `Denied access to ${name} (requires ${def.capability})`,
      metadata: { tool: name, required_capability: def.capability },
    });
    throw new ApiError(`Permission denied: requires admin capability '${def.capability}'`, 403);
  }

  let result;
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfWeek = new Date(now.getTime() - 7 * 86400000);

  switch (name) {
    case 'search_marketplace_gigs': {
      const filter = { status: { $in: ['published', 'featured'] } };
      if (args.category) filter.category_id = String(args.category);
      if (args.query) {
        const rx = escapeRegex(args.query);
        filter.$or = [
          { title: { $regex: rx, $options: 'i' } },
          { description: { $regex: rx, $options: 'i' } },
          { tags: { $regex: rx, $options: 'i' } },
        ];
      }
      if (args.maxBudget && Number.isFinite(Number(args.maxBudget))) {
        filter['packages.basic.price'] = { $lte: Number(args.maxBudget) };
      }
      const gigs = await Gig.find(filter)
        .sort({ visibility_rank: -1, rating_average: -1, total_orders: -1 })
        .limit(10)
        .lean();
      result = gigs.map((g) => ({
        id: String(g._id),
        title: g.title,
        category: g.category_id,
        seller_id: g.seller_id,
        rating: g.rating_average || 0,
        reviews: g.total_reviews || 0,
        orders: g.total_orders || 0,
        packages: {
          basic: g.packages?.basic ? { price: g.packages.basic.price, days: g.packages.basic.delivery_days, revisions: g.packages.basic.revisions } : null,
          standard: g.packages?.standard ? { price: g.packages.standard.price, days: g.packages.standard.delivery_days, revisions: g.packages.standard.revisions } : null,
          premium: g.packages?.premium ? { price: g.packages.premium.price, days: g.packages.premium.delivery_days, revisions: g.packages.premium.revisions } : null,
        },
        url: `/gig/${g._id}`,
      }));
      break;
    }

    case 'compare_sellers': {
      const sellers = await SellerProfile.find({ status: 'approved' })
        .sort({ rating_average: -1, total_orders: -1 })
        .limit(8)
        .lean();
      result = sellers.map((s) => ({
        user_id: s.user_id,
        display_name: s.display_name,
        level: s.level,
        rating: s.rating_average || 0,
        total_reviews: s.total_reviews || 0,
        total_orders: s.total_orders || 0,
        completion_rate: s.completion_rate,
        skills: s.skills || [],
        country: s.country,
        is_verified: !!s.is_verified,
        profile_url: `/seller-profile/${s.user_id}`,
      }));
      break;
    }

    case 'get_platform_policies': {
      const settings = await PlatformSettings.find({
        key: { $in: ['platform_name', 'commission_rate', 'service_fee_rate', 'min_withdrawal', 'withdrawal_fee_rate', 'maintenance_mode'] },
      }).lean();
      result = {
        policies: PLATFORM_POLICIES,
        live_settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
      };
      break;
    }

    case 'get_my_orders': {
      const orders = await Order.find({ $or: [{ buyer_id: user.id }, { seller_id: user.id }] })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean();
      result = orders.map((o) => ({
        id: String(o._id),
        order_number: o.order_number,
        gig_title: o.gig_title,
        role: o.buyer_id === user.id ? 'buyer' : 'seller',
        status: o.status,
        total_amount: o.total_amount,
        seller_earnings: o.seller_earnings,
        due_date: o.due_date,
        refund_destination: o.refund_destination,
      }));
      break;
    }

    case 'get_my_wallet': {
      const w = await Wallet.findOne({ user_id: user.id }).lean();
      result = w
        ? {
            available_balance: w.available_balance || 0,
            escrow_balance: w.escrow_balance || 0,
            pending_balance: w.pending_balance || 0,
            total_earned: w.total_earned || 0,
            total_withdrawn: w.total_withdrawn || 0,
            total_spent: w.total_spent || 0,
            currency: w.currency || 'USD',
          }
        : { available_balance: 0, escrow_balance: 0, pending_balance: 0, total_earned: 0, total_withdrawn: 0, total_spent: 0, currency: 'USD' };
      break;
    }

    case 'get_my_notifications': {
      const notes = await Notification.find({ user_id: user.id }).sort({ createdAt: -1 }).limit(10).lean();
      result = notes.map((n) => ({ title: n.title, message: n.message, type: n.type, is_read: n.is_read, created_at: n.createdAt }));
      break;
    }

    case 'get_my_seller_analytics': {
      const [profile, gigs, orders, wallet] = await Promise.all([
        SellerProfile.findOne({ user_id: user.id }).lean(),
        Gig.find({ seller_id: user.id }).lean(),
        Order.find({ seller_id: user.id }).lean(),
        Wallet.findOne({ user_id: user.id }).lean(),
      ]);
      result = {
        profile_status: profile?.status || 'none',
        level: profile?.level || 'new',
        rating_average: profile?.rating_average || 0,
        total_reviews: profile?.total_reviews || 0,
        total_gigs: gigs.length,
        published_gigs: gigs.filter((g) => ['published', 'featured'].includes(g.status)).length,
        total_impressions: gigs.reduce((a, g) => a + (g.impressions || 0), 0),
        total_clicks: gigs.reduce((a, g) => a + (g.clicks || 0), 0),
        orders_total: orders.length,
        orders_active: orders.filter((o) => ['in_progress', 'requirements_pending', 'revision', 'delivered'].includes(o.status)).length,
        orders_completed: orders.filter((o) => o.status === 'completed').length,
        orders_disputed: orders.filter((o) => o.status === 'disputed').length,
        available_balance: wallet?.available_balance || 0,
        escrow_balance: wallet?.escrow_balance || 0,
        total_earned: wallet?.total_earned || 0,
      };
      break;
    }

    case 'get_my_listings': {
      const gigs = await Gig.find({ seller_id: user.id }).sort({ createdAt: -1 }).limit(30).lean();
      result = gigs.map((g) => ({
        id: String(g._id),
        title: g.title,
        status: g.status,
        category_id: g.category_id,
        basic_price: g.packages?.basic?.price || 0,
        total_orders: g.total_orders || 0,
        rating_average: g.rating_average || 0,
      }));
      break;
    }

    case 'get_my_withdrawals': {
      const wds = await Withdrawal.find({ user_id: user.id }).sort({ createdAt: -1 }).limit(20).lean();
      result = wds.map((w) => ({
        id: String(w._id),
        amount: w.amount,
        fee: w.fee,
        net_amount: w.net_amount,
        method: w.method,
        status: w.status,
        created_at: w.createdAt,
      }));
      break;
    }

    case 'admin_platform_overview': {
      const [
        users,
        buyers,
        sellersApproved,
        sellersPending,
        companiesPending,
        gigsPublished,
        gigsPending,
        ordersTotal,
        ordersCompleted,
        ordersDisputed,
        paymentsFailed,
        withdrawalsPending,
        disputesOpen,
        reviewsTotal,
        conversationsTotal,
        ticketsOpen,
        reportsOpen,
        risksOpen,
        campaignsPending,
        websitesTotal,
        aiAssetsTotal,
        approvalsPending,
        errorsUnresolved,
        categoriesTotal,
        failedEmails,
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: 'buyer' }),
        SellerProfile.countDocuments({ status: 'approved' }),
        SellerProfile.countDocuments({ status: 'pending' }),
        CompanyApplication.countDocuments({ status: 'pending' }),
        Gig.countDocuments({ status: { $in: ['published', 'featured'] } }),
        Gig.countDocuments({ status: 'pending_review' }),
        Order.countDocuments(),
        Order.countDocuments({ status: 'completed' }),
        Order.countDocuments({ status: 'disputed' }),
        Payment.countDocuments({ status: 'failed' }),
        Withdrawal.countDocuments({ status: 'pending' }),
        Dispute.countDocuments({ status: { $in: ['open', 'under_review'] } }),
        Review.countDocuments({ status: 'active' }),
        Conversation.countDocuments(),
        SupportTicket.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
        Report.countDocuments({ status: { $in: ['open', 'investigating'] } }),
        RiskCase.countDocuments({ status: { $in: ['open', 'investigating'] } }),
        MarketingCampaign.countDocuments({ status: 'pending_approval' }),
        AIWebsiteProject.countDocuments(),
        AIGeneratedAsset.countDocuments(),
        AIApprovalRequest.countDocuments({ status: 'pending' }),
        AIErrorEvent.countDocuments({ resolved: false }),
        Category.countDocuments({ is_active: true }),
        EmailOutbox.countDocuments({ status: 'failed' }),
      ]);
      result = {
        users,
        buyers,
        sellers_approved: sellersApproved,
        sellers_pending_verification: sellersPending,
        companies_pending: companiesPending,
        gigs_published: gigsPublished,
        gigs_pending_review: gigsPending,
        orders_total: ordersTotal,
        orders_completed: ordersCompleted,
        orders_disputed: ordersDisputed,
        payments_failed: paymentsFailed,
        withdrawals_pending: withdrawalsPending,
        disputes_open: disputesOpen,
        reviews_active: reviewsTotal,
        conversations_total: conversationsTotal,
        support_tickets_open: ticketsOpen,
        reports_open: reportsOpen,
        risk_cases_open: risksOpen,
        campaigns_pending_approval: campaignsPending,
        website_projects_total: websitesTotal,
        ai_generated_assets: aiAssetsTotal,
        ai_approvals_pending: approvalsPending,
        unresolved_errors: errorsUnresolved,
        active_categories: categoriesTotal,
        failed_emails: failedEmails,
      };
      break;
    }

    case 'admin_sellers_registered': {
      const [total, thisMonth, thisWeek, today, pending] = await Promise.all([
        SellerProfile.countDocuments(),
        SellerProfile.countDocuments({ createdAt: { $gte: startOfMonth } }),
        SellerProfile.countDocuments({ createdAt: { $gte: startOfWeek } }),
        SellerProfile.countDocuments({ createdAt: { $gte: startOfDay } }),
        SellerProfile.countDocuments({ status: 'pending' }),
      ]);
      result = { total_sellers: total, registered_this_month: thisMonth, registered_this_week: thisWeek, registered_today: today, pending_approval: pending };
      break;
    }

    case 'admin_top_sellers': {
      const agg = await Order.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: '$seller_id', completed_orders: { $sum: 1 }, total_sales: { $sum: '$price' }, seller_earnings: { $sum: '$seller_earnings' } } },
        { $sort: { completed_orders: -1, total_sales: -1 } },
        { $limit: 10 },
      ]);
      const enriched = [];
      for (const row of agg) {
        const sp = await SellerProfile.findOne({ user_id: row._id }).lean();
        enriched.push({
          seller_id: row._id,
          display_name: sp?.display_name || row._id,
          completed_orders: row.completed_orders,
          total_sales: Math.round((row.total_sales || 0) * 100) / 100,
          seller_earnings: Math.round((row.seller_earnings || 0) * 100) / 100,
        });
      }
      if (!enriched.length) {
        const spFallback = await SellerProfile.find({ status: 'approved' }).sort({ total_orders: -1 }).limit(5).lean();
        result = {
          note: 'No completed Order records in database yet; showing approved seller profile totals instead.',
          profiles: spFallback.map((s) => ({ user_id: s.user_id, display_name: s.display_name, profile_total_orders: s.total_orders, rating: s.rating_average })),
        };
      } else {
        result = { top_sellers: enriched };
      }
      break;
    }

    case 'admin_pending_withdrawals': {
      const wds = await Withdrawal.find({ status: { $in: ['pending', 'processing'] } }).sort({ createdAt: -1 }).limit(30).lean();
      result = {
        count: wds.length,
        total_amount: Math.round(wds.reduce((a, w) => a + (w.amount || 0), 0) * 100) / 100,
        withdrawals: wds.map((w) => ({
          id: String(w._id),
          user_id: w.user_id,
          amount: w.amount,
          net_amount: w.net_amount,
          method: w.method,
          status: w.status,
          provider_status: w.provider_status,
          created_at: w.createdAt,
        })),
      };
      break;
    }

    case 'admin_pending_verifications': {
      const [sellers, companies] = await Promise.all([
        SellerProfile.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(20).lean(),
        CompanyApplication.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(20).lean(),
      ]);
      result = {
        pending_sellers: sellers.map((s) => ({ id: String(s._id), user_id: s.user_id, display_name: s.display_name, country: s.country, created_at: s.createdAt })),
        pending_companies: companies.map((c) => ({ id: String(c._id), user_id: c.user_id, legal_name: c.legal_name, entity_type: c.entity_type, country: c.country, created_at: c.createdAt })),
      };
      break;
    }

    case 'admin_payment_failures': {
      const [failedPayments, failedAttempts, refundPending] = await Promise.all([
        Payment.find({ status: 'failed' }).sort({ createdAt: -1 }).limit(20).lean(),
        PaymentAttempt.find({ status: 'failed' }).sort({ createdAt: -1 }).limit(20).lean(),
        Order.find({ status: 'refund_pending' }).sort({ createdAt: -1 }).limit(20).lean(),
      ]);
      result = {
        failed_payments_count: failedPayments.length,
        failed_attempts_count: failedAttempts.length,
        refund_pending_orders_count: refundPending.length,
        failed_payments: failedPayments.map((p) => ({ id: String(p._id), user_id: p.user_id, amount: p.amount, method: p.method, created_at: p.createdAt })),
        failed_attempts: failedAttempts.map((a) => ({ id: String(a._id), user_id: a.user_id, kind: a.kind, amount: a.amount, provider: a.provider, created_at: a.createdAt })),
        refund_pending_orders: refundPending.map((o) => ({ id: String(o._id), order_number: o.order_number, total_amount: o.total_amount, refund_destination: o.refund_destination })),
      };
      break;
    }

    case 'admin_unusual_orders': {
      const [disputed, stuckEscrow, highValue] = await Promise.all([
        Order.find({ status: 'disputed' }).sort({ createdAt: -1 }).limit(20).lean(),
        Order.find({ status: 'completed', is_escrow_locked: true, is_escrow_released: false }).limit(20).lean(),
        Order.find({ total_amount: { $gte: 1000 } }).sort({ total_amount: -1 }).limit(10).lean(),
      ]);
      result = {
        disputed_orders: disputed.map((o) => ({ id: String(o._id), order_number: o.order_number, total_amount: o.total_amount, buyer_id: o.buyer_id, seller_id: o.seller_id })),
        stuck_escrow_orders: stuckEscrow.map((o) => ({ id: String(o._id), order_number: o.order_number, seller_earnings: o.seller_earnings })),
        high_value_orders: highValue.map((o) => ({ id: String(o._id), order_number: o.order_number, status: o.status, total_amount: o.total_amount })),
      };
      break;
    }

    case 'admin_disputes_and_reports': {
      const [disputes, reports, tickets] = await Promise.all([
        Dispute.find({ status: { $in: ['open', 'under_review'] } }).sort({ createdAt: -1 }).limit(20).lean(),
        Report.find({ status: { $in: ['open', 'investigating'] } }).sort({ createdAt: -1 }).limit(20).lean(),
        SupportTicket.find({ status: { $in: ['open', 'in_progress'] } }).sort({ createdAt: -1 }).limit(20).lean(),
      ]);
      result = {
        open_disputes: disputes.map((d) => ({ id: String(d._id), order_id: d.order_id, reason: d.reason, status: d.status, opened_by: d.opened_by_id })),
        open_reports: reports.map((r) => ({ id: String(r._id), target_type: r.target_type, target_id: r.target_id, reason: r.reason, status: r.status })),
        open_support_tickets: tickets.map((t) => ({ id: String(t._id), user_id: t.user_id, subject: t.subject, priority: t.priority, status: t.status })),
      };
      break;
    }

    case 'admin_security_risks': {
      const risks = await RiskCase.find({ status: { $in: ['open', 'investigating'] } }).sort({ createdAt: -1 }).limit(30).lean();
      result = {
        open_risk_cases: risks.length,
        cases: risks.map((r) => ({
          id: String(r._id),
          severity: r.severity,
          source: r.source,
          summary: r.summary,
          user_id: r.user_id,
          conversation_id: r.conversation_id,
          evidence: (r.evidence || []).slice(0, 2),
          status: r.status,
          created_at: r.createdAt,
        })),
      };
      break;
    }

    case 'admin_revenue_and_commission': {
      const [todayAgg, weekAgg, monthAgg, revenueDoc, commSetting, feeSetting] = await Promise.all([
        Order.aggregate([{ $match: { createdAt: { $gte: startOfDay }, status: { $nin: ['cancelled', 'refunded'] } } }, { $group: { _id: null, sales: { $sum: '$total_amount' }, count: { $sum: 1 }, commission: { $sum: '$commission_amount' } } }]),
        Order.aggregate([{ $match: { createdAt: { $gte: startOfWeek }, status: { $nin: ['cancelled', 'refunded'] } } }, { $group: { _id: null, sales: { $sum: '$total_amount' }, count: { $sum: 1 }, commission: { $sum: '$commission_amount' } } }]),
        Order.aggregate([{ $match: { createdAt: { $gte: startOfMonth }, status: { $nin: ['cancelled', 'refunded'] } } }, { $group: { _id: null, sales: { $sum: '$total_amount' }, count: { $sum: 1 }, commission: { $sum: '$commission_amount' } } }]),
        PlatformRevenue.findOne({ key: 'platform' }).lean(),
        PlatformSettings.findOne({ key: 'commission_rate' }).lean(),
        PlatformSettings.findOne({ key: 'service_fee_rate' }).lean(),
      ]);
      result = {
        today: todayAgg[0] || { sales: 0, count: 0, commission: 0 },
        last_7_days: weekAgg[0] || { sales: 0, count: 0, commission: 0 },
        this_month: monthAgg[0] || { sales: 0, count: 0, commission: 0 },
        platform_revenue_balance_usd: ((revenueDoc?.available_cents || 0) / 100),
        commission_rate: commSetting?.value || '0.05',
        service_fee_rate: feeSetting?.value || '0.05',
      };
      break;
    }

    case 'admin_system_health': {
      const [guardian, errors, providers, reconciliationJobs, failedEmails, recentLogs] = await Promise.all([
        runPlatformGuardian({ autoFix: false }),
        AIErrorEvent.find({ resolved: false }).sort({ createdAt: -1 }).limit(20).lean(),
        getProviderStatuses(),
        AIJob.countDocuments({ status: 'reconciliation_required' }),
        EmailOutbox.countDocuments({ status: 'failed' }),
        ActivityLog.find().sort({ createdAt: -1 }).limit(10).lean(),
      ]);
      result = {
        guardian,
        unresolved_errors_count: errors.length,
        recent_errors: errors.map((e) => ({ source: e.source, severity: e.severity, path: e.path, status_code: e.status_code, message: e.message, created_at: e.createdAt })),
        providers_ready: {
          text: providers.text_ready,
          image: providers.image_ready,
          video: providers.video_ready,
          gemini: providers.providers.gemini.configured,
          openai: providers.providers.openai.configured,
          anthropic: providers.providers.anthropic.configured,
          ollama: providers.providers.ollama.configured,
          runway: providers.providers.runway.configured,
        },
        ai_jobs_needing_reconciliation: reconciliationJobs,
        failed_emails: failedEmails,
        recent_activity_count: recentLogs.length,
      };
      break;
    }
  }

  await logAIAudit({
    actor: user,
    action: 'tool_executed',
    module: 'ai_tools',
    summary: `Executed ${name}`,
    metadata: { tool: name, args },
  });
  return result;
}

// Multilingual intent router (English, Urdu, Roman Urdu) — attaches REAL DB data to AI context
export async function gatherContextualToolData(message, user, mode = 'master') {
  const text = String(message || '').toLowerCase();
  const calls = [];
  const tryTool = async (name, args = {}) => {
    try {
      const data = await executeAITool(name, args, user);
      calls.push({ tool: name, args, status: 'ok', result_summary: 'Retrieved real FreelanceHub database records', data });
    } catch (err) {
      calls.push({ tool: name, args, status: 'denied', result_summary: err.message });
    }
  };

  if (mode === 'owner_admin' || isAdmin(user)) {
    if (/(entire|whole|all|overview|marketplace|check my|poora|sab|report|summary|today|aaj)/.test(text)) {
      await tryTool('admin_platform_overview');
      await tryTool('admin_revenue_and_commission');
    }
    if (/(seller.*(register|signup|month|new|kitne)|new seller|kitne seller)/.test(text)) {
      await tryTool('admin_sellers_registered');
    }
    if (/(most.*order|top seller|best seller|highest|sab se ziada|zyada order)/.test(text)) {
      await tryTool('admin_top_sellers');
    }
    if (/(withdraw|payout|nikal|pending withdraw)/.test(text)) {
      await tryTool('admin_pending_withdrawals');
    }
    if (/(verif|pending seller|company|llc|ltd|approval)/.test(text)) {
      await tryTool('admin_pending_verifications');
    }
    if (/(payment.*fail|checkout|stripe|paypal|fail.*pay|masla)/.test(text)) {
      await tryTool('admin_payment_failures');
    }
    if (/(dispute|report|support|complaint|ticket|shikayat)/.test(text)) {
      await tryTool('admin_disputes_and_reports');
    }
    if (/(scam|suspicious|fraud|security|risk|whatsapp|phishing|alert|dhoka)/.test(text)) {
      await tryTool('admin_security_risks');
    }
    if (/(error|health|api|database|db|bug|broken|down|problem|issue|vulnerability|not working|kharab|kaam nahi)/.test(text)) {
      await tryTool('admin_system_health');
    }
    if (/(unusual|stuck|escrow|high value)/.test(text)) {
      await tryTool('admin_unusual_orders');
    }
    if (/(sale|revenue|commission|earning|kamai|income)/.test(text)) {
      await tryTool('admin_revenue_and_commission');
    }
  }

  const wantsSearch = shouldSearchMarketplace(text);

  // Buyer / Marketplace recommendation & search queries (English, Urdu, Roman Urdu)
  if (wantsSearch) {
    const qMatch =
      /(vtuber|live2d|logo|react|node|shopify|wordpress|website|web|seo|marketing|brand|illustration|video|edit|writing|audio|voice|flutter|python|ai)/i.exec(text)?.[0] || '';
    const budgetMatch = /\$?\s*(\d{2,5})\s*(usd|dollar|\$|budget)?/i.exec(text);
    await tryTool('search_marketplace_gigs', {
      query: qMatch || undefined,
      maxBudget: budgetMatch ? Number(budgetMatch[1]) : undefined,
    });
    if (/(compare|muqabla|best seller|top seller|recommend|suggest)/.test(text)) {
      await tryTool('compare_sellers');
    }
  }

  if (/(order|delivery|status|mera order|my order|purchases?)/.test(text)) {
    await tryTool('get_my_orders');
  }
  if (/(wallet|balance|paisa|paise|money|earning|withdraw|kamai)/.test(text)) {
    await tryTool('get_my_wallet');
    if (user?.is_seller) await tryTool('get_my_withdrawals');
  }
  if (/(policy|refund|fee|commission|rule|how|register|become|account|kaise|qaida|stripe|checkout|paypal|pakistan|iban|debit|card|jazzcash|easypaisa|sadapay|nayapay|raast)/.test(text)) {
    await tryTool('get_platform_policies');
  }
  if (user?.is_seller && /(my gig|my listing|analytics|performance|views|impressions|mera gig|meri listing|stats|dashboard|balance|earning)/.test(text)) {
    await tryTool('get_my_seller_analytics');
    await tryTool('get_my_listings');
  }

  return calls;
}
