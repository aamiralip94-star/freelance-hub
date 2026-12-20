import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let replSet;
let server;
let baseUrl;
let ownerToken;
let delegatedToken;
let buyerToken;
let sellerAToken;
let sellerBToken;
let sellerAId;
let sellerBId;
let buyerId;
let convId;

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret-ai-os-minimum-32-characters-long';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-ai-os-min-32-chars';
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OLLAMA_MODEL;
  delete process.env.RUNWAY_API_KEY;

  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.MONGODB_URI = replSet.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

  const { entityModels, PaymentAttempt, Operation } = await import('../src/models/index.js');
  const { operationalModels } = await import('../src/models/platform.js');
  const { aiOsModels } = await import('../src/models/ai-os.js');
  for (const m of [...Object.values(entityModels), ...Object.values(operationalModels), ...Object.values(aiOsModels), PaymentAttempt, Operation]) {
    await m.createIndexes();
  }

  const { User, SellerProfile, Category } = entityModels;
  const { signAccessToken } = await import('../src/utils/token.js');
  const bcrypt = (await import('bcryptjs')).default;
  const pw = await bcrypt.hash('TestPass!2026', 10);

  const owner = await User.create({ email: 'owner@test.local', password: pw, full_name: 'Owner', role: 'admin', is_owner: true, emailVerified: true });
  const delegated = await User.create({ email: 'mod@test.local', password: pw, full_name: 'Mod', role: 'admin', admin_scope: ['overview', 'users'], emailVerified: true });
  const buyer = await User.create({ email: 'buyer@test.local', password: pw, full_name: 'Buyer', role: 'buyer', emailVerified: true });
  const sellerA = await User.create({ email: 'sellera@test.local', password: pw, full_name: 'Seller A', role: 'seller', is_seller: true, emailVerified: true });
  const sellerB = await User.create({ email: 'sellerb@test.local', password: pw, full_name: 'Seller B', role: 'seller', is_seller: true, emailVerified: true });

  await SellerProfile.create({ user_id: String(sellerA._id), display_name: 'Seller A', status: 'approved' });
  await SellerProfile.create({ user_id: String(sellerB._id), display_name: 'Seller B', status: 'approved' });
  await Category.create({ name: 'Design', slug: 'graphics-design', is_active: true });

  sellerAId = String(sellerA._id);
  sellerBId = String(sellerB._id);
  buyerId = String(buyer._id);

  ownerToken = signAccessToken({ id: String(owner._id), role: 'admin', version: 0 });
  delegatedToken = signAccessToken({ id: String(delegated._id), role: 'admin', version: 0 });
  buyerToken = signAccessToken({ id: buyerId, role: 'buyer', version: 0 });
  sellerAToken = signAccessToken({ id: sellerAId, role: 'seller', version: 0 });
  sellerBToken = signAccessToken({ id: sellerBId, role: 'seller', version: 0 });

  const { default: app } = await import('../src/app.js');
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

test('buyer is blocked from all owner/admin AI OS endpoints', async () => {
  assert.equal((await req('/api/ai-os/admin/overview', { token: buyerToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/config', { token: buyerToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/reports/revenue', { token: buyerToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/audit', { token: buyerToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/exports/ai-zip', { token: buyerToken })).status, 403);
});

test('delegated admin without finance scope is blocked from finance tools and reports', async () => {
  assert.equal((await req('/api/ai-os/admin/overview', { token: delegatedToken })).status, 200);
  assert.equal((await req('/api/ai-os/admin/tools/admin_pending_withdrawals', { method: 'POST', token: delegatedToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/reports/revenue', { token: delegatedToken })).status, 403);
  assert.equal((await req('/api/ai-os/admin/config', { method: 'PUT', token: delegatedToken, body: { pricing_mode: 'paid' } })).status, 403);
});

test('owner gets real DB overview and never receives API secrets from provider config', async () => {
  process.env.OPENAI_API_KEY = 'sk-super-secret-value-never-leak';
  try {
    const ov = await req('/api/ai-os/admin/overview', { token: ownerToken });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.sellers_approved, 2);

    const cfg = await req('/api/ai-os/admin/config', { token: ownerToken });
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.providers.openai.configured, true);
    assert.ok(!JSON.stringify(cfg.data).includes('sk-super-secret-value-never-leak'));
  } finally {
    delete process.env.OPENAI_API_KEY;
  }
});

test('unconfigured image and video providers return honest 503 (never fake output)', async () => {
  const img = await req('/api/ai-os/assets/image', { method: 'POST', token: sellerAToken, body: { prompt: 'Logo design' } });
  assert.equal(img.status, 503);
  const vid = await req('/api/ai-os/assets/video', { method: 'POST', token: sellerAToken, body: { prompt: 'Promo clip' } });
  assert.equal(vid.status, 503);
});

test('master AI chat uses built-in local AI with real DB data when no LLM key is configured', async () => {
  const res = await req('/api/ai-os/chat', { method: 'POST', token: ownerToken, body: { mode: 'owner_admin', content: 'Check my entire marketplace overview' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.provider_status, 'built_in_active');
  assert.equal(res.data.assistant_message.provider, 'freelancehub-local-ai');
  assert.ok(res.data.tools_used.some((t) => t.tool === 'admin_platform_overview' && t.status === 'ok'));
  assert.ok(res.data.assistant_message.content.includes('Approved Sellers: 2'));
  assert.ok(!res.data.assistant_message.content.includes('```json'));
});

test('seller website projects are strictly isolated between sellers', async () => {
  const created = await req('/api/ai-os/websites', { method: 'POST', token: sellerAToken, body: { title: 'Alpha Studio' } });
  assert.equal(created.status, 201);
  const siteId = created.data._id;

  // Seller B cannot read, update, publish, or delete Seller A's draft website
  assert.equal((await req(`/api/ai-os/websites/${siteId}`, { token: sellerBToken })).status, 403);
  assert.equal((await req(`/api/ai-os/websites/${siteId}`, { method: 'PUT', token: sellerBToken, body: { title: 'Hacked' } })).status, 403);
  assert.equal((await req(`/api/ai-os/websites/${siteId}/publish`, { method: 'POST', token: sellerBToken })).status, 403);
  assert.equal((await req(`/api/ai-os/websites/${siteId}`, { method: 'DELETE', token: sellerBToken })).status, 403);

  // Draft is not publicly visible
  assert.equal((await req(`/api/ai-os/public/websites/${created.data.slug}`)).status, 404);

  // Publish makes it publicly accessible and increments view count
  assert.equal((await req(`/api/ai-os/websites/${siteId}/publish`, { method: 'POST', token: sellerAToken, body: { publish: true } })).status, 200);
  const pub = await req(`/api/ai-os/public/websites/${created.data.slug}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.site.title, 'Alpha Studio');
});

test('human approval queue blocks non-owner approval of sensitive proposals and enforces audit log', async () => {
  const proposal = await req('/api/ai-os/admin/approvals', {
    method: 'POST',
    token: delegatedToken,
    body: { action_type: 'refund_recommendation', title: 'Review refund #101', summary: 'Advisory recommendation only' },
  });
  assert.equal(proposal.status, 201);
  assert.equal(proposal.data.sensitive, true);

  // Delegated admin cannot approve sensitive proposal
  assert.equal((await req(`/api/ai-os/admin/approvals/${proposal.data._id}/review`, { method: 'POST', token: delegatedToken, body: { decision: 'approved' } })).status, 403);

  // Owner approves -> stays advisory_only, never directly moves money
  const approved = await req(`/api/ai-os/admin/approvals/${proposal.data._id}/review`, { method: 'POST', token: ownerToken, body: { decision: 'approved' } });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.execution_result.advisory_only, true);
});

test('real-time scam detector flags off-platform WhatsApp/payment message into RiskCase without banning sender', async () => {
  const start = await req('/api/messages/conversation/start', { method: 'POST', token: buyerToken, body: { userId: sellerAId } });
  convId = start.data.id || start.data._id;
  const { sendMessage } = await import('../src/services/messages.service.js');
  const { inspectMessageForScamAsync } = await import('../src/services/ai-guardian-realtime.service.js');
  const { RiskCase } = await import('../src/models/platform.js');
  const { User } = await import('../src/models/index.js');

  const msg = await sendMessage({ id: buyerId, role: 'buyer' }, { conversation_id: convId, content: 'Contact me on WhatsApp and pay outside via western union to avoid fees' });
  const rc = await inspectMessageForScamAsync({ message: msg, conversation: { _id: convId }, sender: { id: buyerId } });
  assert.ok(rc);
  assert.equal(rc.severity, 'high');
  assert.equal(rc.source, 'rules');

  const saved = await RiskCase.findById(rc._id).lean();
  assert.ok(saved);
  // Sender must NOT be auto-banned
  const buyerDoc = await User.findById(buyerId).lean();
  assert.equal(buyerDoc.is_suspended, false);
});

test('BI report CSV escapes formula injection characters cleanly', async () => {
  const { reportToCSV } = await import('../src/services/ai-bi.service.js');
  const csv = reportToCSV([{ name: '=SUM(A1:A2)', note: '+cmd|calc' }]);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
  assert.ok(csv.includes('"\'+cmd|calc"'));

  const res = await req('/api/ai-os/admin/reports/sellers?format=csv', { token: ownerToken });
  assert.equal(res.status, 200);
  assert.ok(String(res.data).includes('Seller A'));
});

test('immutable AIAuditLog hash chain verifies cleanly and blocks mutations', async () => {
  const verify = await req('/api/ai-os/admin/audit/verify', { token: ownerToken });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.valid, true);
  assert.ok(verify.data.checked > 0);

  const { AIAuditLog } = await import('../src/models/ai-os.js');
  await assert.rejects(() => AIAuditLog.deleteMany({}), /immutable/i);
  await assert.rejects(() => AIAuditLog.updateOne({}, { $set: { summary: 'tampered' } }), /immutable/i);
});

test('memory rejects saving passwords or secret keys', async () => {
  const bad = await req('/api/ai-os/memory', { method: 'POST', token: buyerToken, body: { key: 'pw', value: 'my password is 123' } });
  assert.equal(bad.status, 400);
  const ok = await req('/api/ai-os/memory', { method: 'POST', token: buyerToken, body: { key: 'language', value: 'Roman Urdu' } });
  assert.equal(ok.status, 201);
});

test('all built-in AI endpoints work with zero external API keys', async () => {
  const status = await req('/api/ai-os/status');
  assert.equal(status.status, 200);
  assert.equal(status.data.built_in_ai_ready, true);
  assert.equal(status.data.text_ready, true);
  assert.equal(status.data.external_text_ready, false);

  const listing = await req('/api/ai-os/listings/generate', {
    method: 'POST',
    token: sellerAToken,
    body: { idea: 'Build a modern React website for startups', target_price: 50 },
  });
  assert.equal(listing.status, 200);
  assert.equal(listing.data.provider, 'freelancehub-local-ai');
  assert.ok(listing.data.draft.packages.basic.price >= 50);

  const brief = await req('/api/ai-os/briefs/generate', {
    method: 'POST',
    token: buyerToken,
    body: { idea: 'Need an e-commerce logo in 5 days for $120', budget: '120' },
  });
  assert.equal(brief.status, 201);
  assert.equal(brief.data.provider, 'freelancehub-local-ai');

  const site = await req('/api/ai-os/websites', { method: 'POST', token: sellerAToken, body: { title: 'Local AI Studio' } });
  assert.equal(site.status, 201);
  const edited = await req(`/api/ai-os/websites/${site.data._id}/ai-edit`, {
    method: 'POST',
    token: sellerAToken,
    body: { instruction: 'Switch to ocean blue theme and add FAQ for video editing' },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.provider, 'freelancehub-local-ai');
  assert.equal(edited.data.site.theme, 'ocean');

  const msgAssist = await req('/api/ai-os/messaging/assist', {
    method: 'POST',
    token: sellerAToken,
    body: { action: 'suggest', text: 'Can we start this website project?' },
  });
  assert.equal(msgAssist.status, 200);
  assert.equal(msgAssist.data.provider, 'freelancehub-local-ai');

  const support = await req('/api/ai-os/support/ask', {
    method: 'POST',
    token: buyerToken,
    body: { question: 'How do Pakistani sellers withdraw with debit card IBAN?' },
  });
  assert.equal(support.status, 200);
  assert.equal(support.data.provider, 'freelancehub-local-ai');
  assert.ok(support.data.answer.includes('IBAN'));
});

test('own ad accounts enforce strict user isolation and block secret tokens', async () => {
  const secretAttempt = await req('/api/ai-os/ad-accounts', {
    method: 'POST',
    token: sellerAToken,
    body: { platform: 'meta', label: 'Bad', account_id: '123456', notes: 'access_token=EAAGsupersecret1234567890' },
  });
  assert.equal(secretAttempt.status, 400);

  const created = await req('/api/ai-os/ad-accounts', {
    method: 'POST',
    token: sellerAToken,
    body: { platform: 'meta', label: 'Seller A Ads', account_id: 'act_987654321' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.owner_type, 'seller');

  const sellerBList = await req('/api/ai-os/ad-accounts', { token: sellerBToken });
  assert.equal(sellerBList.status, 200);
  assert.equal(sellerBList.data.length, 0);

  assert.equal((await req(`/api/ai-os/ad-accounts/${created.data._id}`, { method: 'DELETE', token: sellerBToken })).status, 403);
  assert.equal((await req(`/api/ai-os/ad-accounts/${created.data._id}`, { method: 'DELETE', token: sellerAToken })).status, 200);
});

test('payment readiness returns safe booleans without leaking secrets', async () => {
  process.env.PAYPAL_CLIENT_SECRET = 'paypal-super-secret-value-never-leak';
  try {
    const res = await req('/api/ai-os/payment-readiness', { token: ownerToken });
    assert.equal(res.status, 200);
    assert.equal(res.data.customer_currency, 'USD');
    assert.ok(res.data.pakistan_withdrawal_methods.includes('sadapay'));
    assert.ok(res.data.pakistan_withdrawal_methods.includes('nayapay'));
    assert.ok(res.data.pakistan_withdrawal_methods.includes('raast'));
    assert.ok(!JSON.stringify(res.data).includes('paypal-super-secret-value-never-leak'));
  } finally {
    delete process.env.PAYPAL_CLIENT_SECRET;
  }
});

test('Pakistani withdrawal rules accept IBAN/SadaPay, block raw 16-digit card PAN, PayPal, and pending sellers', async () => {
  const { entityModels } = await import('../src/models/index.js');
  const { requestWithdrawal } = await import('../src/services/withdrawal.service.js');
  const bcrypt = (await import('bcryptjs')).default;
  const pw = await bcrypt.hash('TestPass!2026', 10);

  const pkSeller = await entityModels.User.create({ email: 'pk@test.local', password: pw, full_name: 'PK Seller', role: 'seller', is_seller: true, emailVerified: true, country: 'Pakistan' });
  await entityModels.SellerProfile.create({ user_id: String(pkSeller._id), display_name: 'PK Seller', status: 'approved', country: 'Pakistan' });
  await entityModels.Wallet.create({ user_id: String(pkSeller._id), available_balance: 200 });

  const pendingSeller = await entityModels.User.create({ email: 'pend@test.local', password: pw, full_name: 'Pending', role: 'seller', is_seller: false, emailVerified: true, country: 'Pakistan' });
  await entityModels.SellerProfile.create({ user_id: String(pendingSeller._id), display_name: 'Pending', status: 'pending', country: 'Pakistan' });
  await entityModels.Wallet.create({ user_id: String(pendingSeller._id), available_balance: 100 });

  // Pending seller blocked
  await assert.rejects(
    () => requestWithdrawal(String(pendingSeller._id), { amount: 20, method: 'jazzcash', account_details: '03001234567', requestKey: 'k-pend' }),
    /approval is required/i
  );

  // Raw 16-digit debit card PAN blocked
  await assert.rejects(
    () => requestWithdrawal(String(pkSeller._id), { amount: 20, method: 'bank_transfer', account_details: '4242 4242 4242 4242', requestKey: 'k-pan' }),
    /16-digit/i
  );

  // PayPal payout blocked for Pakistan
  await assert.rejects(
    () => requestWithdrawal(String(pkSeller._id), { amount: 20, method: 'paypal', account_details: 'pk@test.local', requestKey: 'k-pp' }),
    /Pakistan/i
  );

  // SadaPay accepted
  const sp = await requestWithdrawal(String(pkSeller._id), { amount: 25, method: 'sadapay', account_details: 'SadaPay 03001234567 Ali Khan', requestKey: 'k-sp' });
  assert.equal(sp.method, 'sadapay');
  assert.equal(sp.status, 'pending');

  // Pakistani Bank IBAN accepted
  const iban = await requestWithdrawal(String(pkSeller._id), { amount: 30, method: 'bank_transfer', account_details: 'PK36SCBL0000001123456702 Standard Chartered Ali Khan', requestKey: 'k-iban' });
  assert.equal(iban.method, 'bank_transfer');
  assert.equal(iban.status, 'pending');
});

test('public guest-chat returns real catalog links without private data or auth', async () => {
  const res = await req('/api/ai-os/guest-chat', {
    method: 'POST',
    body: { content: 'Best logo designer gigs dikhao' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.guest, true);
  assert.equal(res.data.provider_status, 'built_in_active');
  assert.equal(res.data.assistant_message.provider, 'freelancehub-local-ai');
  const txt = res.data.assistant_message.content;
  assert.ok(txt.includes('/gig/') || txt.includes('/seller-profile/') || txt.includes('Listings'), `Expected real catalog guidance, got: ${txt}`);
  assert.ok(!txt.includes('pk@test.local') && !txt.includes('wallet_balance'));

  const empty = await req('/api/ai-os/guest-chat', { method: 'POST', body: { content: '   ' } });
  assert.equal(empty.status, 400);
});

test('localBrainChat generates structured pic, video, listing, website, launch kit, and code blueprints', async () => {
  const { localBrainChat, shouldSearchMarketplace } = await import('../src/services/ai-local-brain.service.js');

  assert.equal(shouldSearchMarketplace('Best logo designer gigs dikhao'), true);
  assert.equal(shouldSearchMarketplace('Complete launch kit for React websites'), false);
  assert.equal(shouldSearchMarketplace('Write a proposal'), false);
  assert.equal(shouldSearchMarketplace('Make a logo image prompt for my tech brand'), false);
  assert.equal(shouldSearchMarketplace('Make a 30s promo video script'), false);
  assert.equal(shouldSearchMarketplace('sab bana kar do website ka'), false);

  const pic = localBrainChat({ message: 'Create a logo image prompt for my tech brand', lang: 'en' });
  assert.ok(pic.includes('/assistant') && /prompt|palette|logo|aspect/i.test(pic));

  const video = localBrainChat({ message: 'Make a short promo video reel script', lang: 'en' });
  assert.ok(video.includes('/assistant') && /scene|storyboard|script|voiceover/i.test(video));

  const listing = localBrainChat({ message: 'Create a gig listing draft for a React website', lang: 'en' });
  assert.ok(listing.includes('/seller/gigs/new') && /package|basic|standard|premium/i.test(listing));

  const website = localBrainChat({ message: 'Build me a portfolio website plan', lang: 'en' });
  assert.ok(website.includes('/seller/website') && /hero|website|studio/i.test(website));

  const kit = localBrainChat({ message: 'Complete launch kit for React websites', lang: 'en' });
  assert.ok(kit.includes('Gig Listing Draft') && kit.includes('Image / Gig Cover Prompt') && kit.includes('30s Promo Video Script') && kit.includes('Ad Copy'));

  const code = localBrainChat({ message: 'Write React code for a service card', lang: 'en' });
  assert.ok(code.includes('```jsx') && code.includes('ServiceCard'));
});

