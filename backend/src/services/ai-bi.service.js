import {
  User,
  SellerProfile,
  BuyerProfile,
  Gig,
  Order,
  Payment,
  Withdrawal,
  Dispute,
  Review,
} from '../models/index.js';
import { RiskCase, MarketingCampaign, PlatformRevenue } from '../models/platform.js';
import { AIUsageRecord, AIErrorEvent } from '../models/ai-os.js';
import { hasPermission } from '../utils/permissions.js';
import { ApiError } from '../utils/apiError.js';
import { logAIAudit } from './ai-audit.service.js';

const REPORT_CAPABILITY = {
  daily: 'overview',
  weekly: 'overview',
  monthly: 'overview',
  sellers: 'users',
  buyers: 'users',
  revenue: 'finance',
  commission: 'finance',
  payments: 'finance',
  withdrawals: 'finance',
  disputes: 'cases',
  listings: 'catalog',
  marketing: 'finance',
  reviews: 'cases',
  security: 'security',
  ai_usage: 'overview',
};

function startDateFor(type) {
  const now = new Date();
  if (type === 'daily') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (type === 'weekly') return new Date(now.getTime() - 7 * 86400000);
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

const csvSafe = (value) => {
  const str = String(value ?? '');
  const escaped = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${escaped.replace(/"/g, '""')}"`;
};

export function reportToCSV(rows) {
  if (!Array.isArray(rows) || !rows.length) return 'message\n"No records found"\n';
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r || {})))];
  const header = keys.map(csvSafe).join(',');
  const body = rows.map((row) =>
    keys
      .map((k) => {
        const v = row?.[k];
        return csvSafe(v && typeof v === 'object' ? JSON.stringify(v) : v);
      })
      .join(',')
  );
  return [header, ...body].join('\n');
}

export async function generateReport(user, type) {
  const cap = REPORT_CAPABILITY[type];
  if (!cap) throw new ApiError(`Unknown report type '${type}'. Available: ${Object.keys(REPORT_CAPABILITY).join(', ')}`, 400);
  if (!hasPermission(user, cap)) throw new ApiError(`Permission denied: requires '${cap}' capability`, 403);

  const generatedAt = new Date().toISOString();
  let rows = [];
  let summary = {};

  switch (type) {
    case 'daily':
    case 'weekly':
    case 'monthly': {
      const since = startDateFor(type);
      const [newUsers, newSellers, newGigs, ordersAgg, withdrawalsPending, disputesOpened, risksOpened, errorsCount] =
        await Promise.all([
          User.countDocuments({ createdAt: { $gte: since } }),
          SellerProfile.countDocuments({ createdAt: { $gte: since } }),
          Gig.countDocuments({ createdAt: { $gte: since } }),
          Order.aggregate([
            { $match: { createdAt: { $gte: since }, status: { $nin: ['cancelled', 'refunded'] } } },
            { $group: { _id: null, count: { $sum: 1 }, gross_volume: { $sum: '$total_amount' }, commission: { $sum: '$commission_amount' } } },
          ]),
          Withdrawal.countDocuments({ status: 'pending', createdAt: { $gte: since } }),
          Dispute.countDocuments({ createdAt: { $gte: since } }),
          RiskCase.countDocuments({ createdAt: { $gte: since } }),
          AIErrorEvent.countDocuments({ createdAt: { $gte: since } }),
        ]);
      const o = ordersAgg[0] || { count: 0, gross_volume: 0, commission: 0 };
      summary = {
        period: type,
        since: since.toISOString(),
        new_users: newUsers,
        new_sellers: newSellers,
        new_gigs: newGigs,
        orders_count: o.count,
        gross_volume_usd: Math.round((o.gross_volume || 0) * 100) / 100,
        commission_usd: Math.round((o.commission || 0) * 100) / 100,
        withdrawals_pending: withdrawalsPending,
        disputes_opened: disputesOpened,
        risk_cases_opened: risksOpened,
        error_events: errorsCount,
      };
      rows = [summary];
      break;
    }

    case 'sellers': {
      const sellers = await SellerProfile.find().sort({ total_orders: -1, rating_average: -1 }).limit(200).lean();
      rows = sellers.map((s) => ({
        user_id: s.user_id,
        display_name: s.display_name,
        status: s.status,
        level: s.level,
        country: s.country || '',
        is_verified: !!s.is_verified,
        rating_average: s.rating_average || 0,
        total_reviews: s.total_reviews || 0,
        total_orders: s.total_orders || 0,
        total_earnings: s.total_earnings || 0,
        created_at: s.createdAt,
      }));
      summary = { total_sellers: rows.length, approved: rows.filter((r) => r.status === 'approved').length, pending: rows.filter((r) => r.status === 'pending').length };
      break;
    }

    case 'buyers': {
      const buyers = await BuyerProfile.find().sort({ total_spent: -1 }).limit(200).lean();
      rows = buyers.map((b) => ({
        user_id: b.user_id,
        display_name: b.display_name || '',
        country: b.country || '',
        total_orders: b.total_orders || 0,
        total_spent: b.total_spent || 0,
        created_at: b.createdAt,
      }));
      summary = { total_buyers: rows.length, total_spent_usd: Math.round(rows.reduce((a, r) => a + r.total_spent, 0) * 100) / 100 };
      break;
    }

    case 'revenue':
    case 'commission': {
      const [orders, revDoc] = await Promise.all([
        Order.find({ status: { $nin: ['cancelled', 'refunded'] } }).sort({ createdAt: -1 }).limit(250).lean(),
        PlatformRevenue.findOne({ key: 'platform' }).lean(),
      ]);
      rows = orders.map((o) => ({
        order_number: o.order_number,
        status: o.status,
        price: o.price,
        service_fee: o.service_fee,
        total_amount: o.total_amount,
        commission_amount: o.commission_amount,
        seller_earnings: o.seller_earnings,
        created_at: o.createdAt,
      }));
      summary = {
        orders_counted: rows.length,
        total_gross_usd: Math.round(rows.reduce((a, r) => a + (r.total_amount || 0), 0) * 100) / 100,
        total_commission_usd: Math.round(rows.reduce((a, r) => a + (r.commission_amount || 0), 0) * 100) / 100,
        total_service_fees_usd: Math.round(rows.reduce((a, r) => a + (r.service_fee || 0), 0) * 100) / 100,
        platform_ledger_available_usd: (revDoc?.available_cents || 0) / 100,
      };
      break;
    }

    case 'payments': {
      const payments = await Payment.find().sort({ createdAt: -1 }).limit(250).lean();
      rows = payments.map((p) => ({
        id: String(p._id),
        user_id: p.user_id,
        order_id: p.order_id || '',
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        status: p.status,
        provider: p.provider || '',
        created_at: p.createdAt,
      }));
      summary = { total: rows.length, completed: rows.filter((r) => r.status === 'completed').length, failed: rows.filter((r) => r.status === 'failed').length };
      break;
    }

    case 'withdrawals': {
      const wds = await Withdrawal.find().sort({ createdAt: -1 }).limit(250).lean();
      rows = wds.map((w) => ({
        id: String(w._id),
        user_id: w.user_id,
        amount: w.amount,
        fee: w.fee,
        net_amount: w.net_amount,
        method: w.method,
        status: w.status,
        provider_status: w.provider_status || '',
        created_at: w.createdAt,
      }));
      summary = {
        total: rows.length,
        pending: rows.filter((r) => r.status === 'pending').length,
        pending_amount_usd: Math.round(rows.filter((r) => r.status === 'pending').reduce((a, r) => a + r.amount, 0) * 100) / 100,
      };
      break;
    }

    case 'disputes': {
      const disputes = await Dispute.find().sort({ createdAt: -1 }).limit(200).lean();
      rows = disputes.map((d) => ({
        id: String(d._id),
        order_id: d.order_id,
        opened_by_id: d.opened_by_id,
        reason: d.reason,
        status: d.status,
        resolution: d.resolution || '',
        created_at: d.createdAt,
      }));
      summary = { total: rows.length, open: rows.filter((r) => ['open', 'under_review'].includes(r.status)).length };
      break;
    }

    case 'listings': {
      const gigs = await Gig.find().sort({ total_orders: -1, createdAt: -1 }).limit(250).lean();
      rows = gigs.map((g) => ({
        id: String(g._id),
        seller_id: g.seller_id,
        title: g.title,
        category_id: g.category_id,
        status: g.status,
        basic_price: g.packages?.basic?.price || 0,
        total_orders: g.total_orders || 0,
        impressions: g.impressions || 0,
        clicks: g.clicks || 0,
        rating_average: g.rating_average || 0,
      }));
      summary = { total: rows.length, published: rows.filter((r) => ['published', 'featured'].includes(r.status)).length, pending_review: rows.filter((r) => r.status === 'pending_review').length };
      break;
    }

    case 'marketing': {
      const campaigns = await MarketingCampaign.find().sort({ createdAt: -1 }).limit(200).lean();
      rows = campaigns.map((c) => ({
        id: String(c._id),
        user_id: c.user_id,
        name: c.name,
        status: c.status,
        budget_usd: (c.budget_cents || 0) / 100,
        created_at: c.createdAt,
      }));
      summary = { total: rows.length, pending_approval: rows.filter((r) => r.status === 'pending_approval').length };
      break;
    }

    case 'reviews': {
      const reviews = await Review.find().sort({ createdAt: -1 }).limit(200).lean();
      rows = reviews.map((r) => ({
        id: String(r._id),
        gig_id: r.gig_id,
        seller_id: r.seller_id,
        rating: r.rating,
        status: r.status,
        comment: (r.comment || '').slice(0, 300),
        created_at: r.createdAt,
      }));
      summary = {
        total: rows.length,
        flagged: rows.filter((r) => r.status === 'flagged').length,
        average_rating: rows.length ? Math.round((rows.reduce((a, r) => a + r.rating, 0) / rows.length) * 100) / 100 : 0,
      };
      break;
    }

    case 'security': {
      const risks = await RiskCase.find().sort({ createdAt: -1 }).limit(200).lean();
      rows = risks.map((r) => ({
        id: String(r._id),
        severity: r.severity,
        source: r.source,
        status: r.status,
        user_id: r.user_id || '',
        conversation_id: r.conversation_id || '',
        summary: r.summary,
        created_at: r.createdAt,
      }));
      summary = { total: rows.length, open: rows.filter((r) => ['open', 'investigating'].includes(r.status)).length, high_severity: rows.filter((r) => r.severity === 'high').length };
      break;
    }

    case 'ai_usage': {
      const usage = await AIUsageRecord.find().sort({ createdAt: -1 }).limit(500).lean();
      rows = usage.map((u) => ({
        user_id: u.user_id,
        provider: u.provider,
        model: u.model,
        task: u.task,
        status: u.status,
        duration_ms: u.duration_ms,
        cost_cents: u.cost_cents,
        day_key: u.day_key,
        created_at: u.createdAt,
      }));
      summary = {
        total_requests: rows.length,
        succeeded: rows.filter((r) => r.status === 'success').length,
        failed: rows.filter((r) => r.status === 'failed').length,
      };
      break;
    }
  }

  await logAIAudit({ actor: user, action: 'bi_report_generated', module: 'ai_bi', summary: `Generated ${type} report (${rows.length} rows)` });
  return { type, generated_at: generatedAt, summary, rows };
}
