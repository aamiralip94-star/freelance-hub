import {
  Wallet,
  Order,
  User,
  PlatformSettings,
  Transaction,
  Payment,
  Gig,
  Withdrawal,
  ActivityLog,
} from '../models/index.js';
import config from '../config/index.js';
import mongoose from 'mongoose';

export const runPlatformGuardian = async (options = {}) => {
  const checks = [];
  const add = (severity, category, message, fix = null) => {
    checks.push({ severity, category, message, fix, timestamp: new Date().toISOString() });
  };
  if(options.autoFix) throw new Error('Automatic financial repairs are disabled; review reconciliation reports');
  const autoFix = false;

  // Database
  if (mongoose.connection.readyState !== 1) {
    add('critical', 'database', 'MongoDB is not connected');
  } else {
    add('ok', 'database', 'MongoDB connected');
  }

  // JWT production
  if (config.env === 'production') {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('dev-secret')) {
      add('critical', 'security', 'JWT_SECRET is weak or missing in production');
    }
  }

  // Stripe
  if (!config.stripe.secretKey) {
    add('warning', 'payments', 'STRIPE_SECRET_KEY not set — card payments disabled');
  } else {
    add('ok', 'payments', 'Stripe secret key configured via environment');
  }

  const secretInDb = await PlatformSettings.findOne({ key: 'stripe_secret_key' });
  if (secretInDb?.value) {
    add('critical', 'security', 'Stripe secret key found in database — should only be in env vars');
    if (autoFix) {
      await PlatformSettings.deleteOne({ key: 'stripe_secret_key' });
      add('fixed', 'security', 'Removed stripe_secret_key from database');
    }
  }

  // SMTP
  if (!config.smtp.user || !config.smtp.pass) {
    add('warning', 'email', 'SMTP not configured — forgot-password emails will fail in production');
  } else {
    add('ok', 'email', 'SMTP configured for password reset emails');
  }

  // PayPal
  if (!process.env.PAYPAL_CLIENT_ID) {
    add('info', 'payments', 'PayPal not configured — seller PayPal payouts are manual');
  }

  // Wallet integrity
  const negativeWallets = await Wallet.find({
    $or: [
      { available_balance: { $lt: 0 } },
      { escrow_balance: { $lt: 0 } },
      { pending_balance: { $lt: 0 } },
    ],
  });
  for (const w of negativeWallets) {
    add('critical', 'wallet', `Wallet ${w._id} has negative balance (user ${w.user_id})`);
    if (autoFix) {
      if (w.available_balance < 0) w.available_balance = 0;
      if (w.escrow_balance < 0) w.escrow_balance = 0;
      if (w.pending_balance < 0) w.pending_balance = 0;
      await w.save();
      add('fixed', 'wallet', `Corrected negative balances for user ${w.user_id}`);
    }
  }

  // Orphan wallets without users
  const wallets = await Wallet.find().limit(500);
  for (const w of wallets) {
    const u = await User.findById(w.user_id);
    if (!u) {
      add('warning', 'wallet', `Wallet exists for missing user ${w.user_id}`);
    }
  }

  // Orders stuck in escrow
  const stuckOrders = await Order.find({
    status: 'completed',
    is_escrow_released: false,
    is_escrow_locked: true,
  }).limit(20);
  for (const o of stuckOrders) {
    add('warning', 'orders', `Order ${o.order_number} completed but escrow not released`);
    if (autoFix) {
      const { releaseEscrowForOrder } = await import('./order.service.js');
      try {
        await releaseEscrowForOrder(o._id.toString(), o.buyer_id);
        add('fixed', 'orders', `Released escrow for ${o.order_number}`);
      } catch (e) {
        add('error', 'orders', `Failed to release escrow for ${o.order_number}: ${e.message}`);
      }
    }
  }

  // Suspended admin check
  const admins = await User.find({ role: 'admin', is_suspended: true });
  if (admins.length) add('warning', 'users', `${admins.length} admin account(s) suspended`);

  // Pending withdrawals backlog
  const pendingWd = await Withdrawal.countDocuments({ status: 'pending' });
  if (pendingWd > 10) add('warning', 'finance', `${pendingWd} pending withdrawals need admin review`);

  // Gig without seller
  const orphanGigs = await Gig.find({ seller_id: { $exists: true } }).limit(100);
  for (const g of orphanGigs) {
    const s = await User.findById(g.seller_id);
    if (!s) add('warning', 'gigs', `Gig "${g.title}" has invalid seller_id`);
  }

  // Duplicate payment records
  const dupPayments = await Payment.aggregate([
    { $match: { provider_ref: { $ne: null } } },
    { $group: { _id: '$provider_ref', count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 10 },
  ]);
  for (const d of dupPayments) {
    add('critical', 'payments', `Duplicate Stripe payment ref: ${d._id} (${d.count}x)`);
  }

  // Platform commission sanity
  const commSetting = await PlatformSettings.findOne({ key: 'commission_rate' });
  if (commSetting) {
    const rate = parseFloat(commSetting.value);
    if (isNaN(rate) || rate < 0 || rate > 0.5) {
      add('warning', 'finance', `Commission rate ${commSetting.value} looks invalid (expected 0–0.5)`);
    }
  }

  // Health summary
  const summary = {
    critical: checks.filter((c) => c.severity === 'critical').length,
    warning: checks.filter((c) => c.severity === 'warning').length,
    ok: checks.filter((c) => c.severity === 'ok').length,
    fixed: checks.filter((c) => c.severity === 'fixed').length,
    total: checks.length,
    healthy: checks.filter((c) => c.severity === 'critical').length === 0,
  };

  await ActivityLog.create({
    user_id: 'system',
    action: 'guardian_scan',
    entity_type: 'Platform',
    metadata: summary,
  }).catch(() => {});

  return { summary, checks, scannedAt: new Date().toISOString() };
};

export const getGuardianHistory = async (limit = 10) => {
  const logs = await ActivityLog.find({ action: 'guardian_scan' })
    .sort({ createdAt: -1 })
    .limit(limit);
  return logs.map((l) => ({
    id: l._id.toString(),
    scannedAt: l.createdAt,
    summary: l.metadata,
  }));
};
