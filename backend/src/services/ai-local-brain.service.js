// FreelanceHub Built-in Self-Contained AI Engine
// Works 100% locally with ZERO external API keys required.
// Strictly grounded in real MongoDB records & official platform policies — never invents data or fake transactions.

import { detectCategory, detectSpam } from './ai.service.js';

const SENSITIVE_RE =
  /\b(password|passwd|passcode|otp|verification code|cvv|cvc|card number|secret key|api[_ -]?key|sk-[a-z0-9_-]{12,}|pk_live_|sk_live_)\b/i;

const NICHE_KEYWORDS = {
  'graphics-design': ['logo', 'brand', 'banner', 'thumbnail', 'flyer', 'poster', 'illustration', 'vtuber', 'live2d', 'mascot', 'ui', 'ux', 'figma', 'photoshop', 'canva', 'design', 'art', 'avatar'],
  'programming-tech': ['website', 'web', 'react', 'node', 'nextjs', 'fullstack', 'backend', 'frontend', 'api', 'app', 'mobile', 'flutter', 'shopify', 'wordpress', 'bug', 'fix', 'script', 'python', 'javascript', 'database', 'code', 'developer', 'mern'],
  'digital-marketing': ['seo', 'ads', 'meta', 'facebook', 'tiktok', 'instagram', 'google ads', 'marketing', 'social media', 'lead', 'campaign', 'traffic', 'growth'],
  'writing-translation': ['article', 'blog', 'copywriting', 'translation', 'urdu', 'english', 'content', 'script', 'resume', 'cv', 'ebook', 'writer', 'proofread'],
  'video-animation': ['video', 'edit', 'editing', 'reels', 'shorts', 'youtube', 'animation', 'after effects', 'premiere', 'intro', 'motion', '3d'],
  'music-audio': ['audio', 'music', 'voiceover', 'voice', 'podcast', 'mix', 'master', 'beat', 'sound'],
  'business': ['virtual assistant', 'data entry', 'excel', 'bookkeeping', 'business plan', 'consulting', 'llc', 'research', 'support'],
  'ai-services': ['ai', 'chatbot', 'automation', 'gpt', 'prompt', 'bot', 'agent', 'workflow', 'machine learning'],
};

function detectBestCategory(idea, categories = []) {
  const lower = String(idea || '').toLowerCase();
  let bestSlug = '';
  let bestScore = 0;
  for (const [slug, words] of Object.entries(NICHE_KEYWORDS)) {
    const score = words.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      bestSlug = slug;
    }
  }
  if (bestSlug && (!categories.length || categories.some((c) => c.slug === bestSlug))) {
    return bestSlug;
  }
  const fallback = detectCategory(idea);
  const found = categories.find((c) => c.name?.toLowerCase().includes(String(fallback).toLowerCase().split(' ')[0]) || c.slug === bestSlug);
  return found?.slug || categories[0]?.slug || 'programming-tech';
}

function extractTags(idea, categorySlug) {
  const stop = new Set(['i', 'will', 'want', 'need', 'to', 'a', 'an', 'the', 'for', 'and', 'or', 'with', 'in', 'on', 'of', 'my', 'your', 'our', 'can', 'do', 'make', 'create', 'build', 'give', 'best', 'good', 'professional', 'service', 'ka', 'ki', 'ke', 'hai', 'aur', 'mein', 'ko', 'chahiye', 'banwana', 'karna']);
  const tokens = String(idea || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  const unique = [...new Set(tokens)].slice(0, 5);
  const nicheDefaults = (NICHE_KEYWORDS[categorySlug] || ['freelance', 'custom', 'fast-delivery', 'quality', 'expert']).slice(0, 5);
  for (const d of nicheDefaults) {
    if (unique.length >= 5) break;
    if (!unique.includes(d)) unique.push(d);
  }
  return unique.slice(0, 5);
}

function parsePriceHint(text, fallback = 30) {
  const m = /\$?\s*(\d{1,5}(?:\.\d{1,2})?)\s*(usd|\$|dollars?)?/i.exec(String(text || ''));
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n >= 5 && n <= 10000) return Math.round(n);
  }
  return fallback;
}

function parseDaysHint(text, fallback = 7) {
  const m = /(\d{1,3})\s*(days?|din|week|weeks|hafte)/i.exec(String(text || ''));
  if (m) {
    const n = Number(m[1]);
    if (/week|hafte/i.test(m[2])) return Math.min(365, Math.max(1, n * 7));
    return Math.min(365, Math.max(1, n));
  }
  return fallback;
}

function fmtMoney(n) {
  return `$${(Number(n) || 0).toFixed(2)}`;
}

function formatToolSection(toolCall, lang) {
  const { tool, data, status, result_summary } = toolCall;
  if (status !== 'ok') {
    return `- **${tool}**: Blocked (${result_summary})`;
  }
  if (!data) return '';

  switch (tool) {
    case 'admin_platform_overview':
      return lang === 'roman_ur'
        ? `**Marketplace Overview (Live Database)**\n- Total Users: **${data.users}** (Buyers: ${data.buyers}, Approved Sellers: ${data.sellers_approved}, Pending Seller Verification: ${data.sellers_pending_verification})\n- Pending Company (LLC/LTD) Applications: **${data.companies_pending}**\n- Listings: **${data.gigs_published}** published, **${data.gigs_pending_review}** pending review\n- Orders: **${data.orders_total}** total, **${data.orders_completed}** completed, **${data.orders_disputed}** disputed\n- Finance Alerts: **${data.payments_failed}** failed payments, **${data.withdrawals_pending}** pending withdrawals\n- Support & Safety: **${data.disputes_open}** open disputes, **${data.support_tickets_open}** open tickets, **${data.risk_cases_open}** open risk/scam cases\n- Tech Health: **${data.unresolved_errors}** unresolved errors, **${data.failed_emails}** failed emails, **${data.ai_approvals_pending}** pending AI approvals`
        : `**Marketplace Overview (Live Database)**\n- Users: **${data.users}** (Buyers: ${data.buyers}, Approved Sellers: ${data.sellers_approved}, Pending Verification: ${data.sellers_pending_verification})\n- Pending Company Applications: **${data.companies_pending}**\n- Gigs: **${data.gigs_published}** published, **${data.gigs_pending_review}** pending review\n- Orders: **${data.orders_total}** total, **${data.orders_completed}** completed, **${data.orders_disputed}** disputed\n- Payments & Payouts: **${data.payments_failed}** failed payments, **${data.withdrawals_pending}** pending withdrawals\n- Trust & Support: **${data.disputes_open}** open disputes, **${data.support_tickets_open}** open tickets, **${data.risk_cases_open}** open security risk cases\n- Platform Health: **${data.unresolved_errors}** unresolved errors, **${data.failed_emails}** failed emails, **${data.ai_approvals_pending}** pending approvals`;

    case 'admin_sellers_registered':
      return `**Seller Registrations (Real DB)**\n- Total Sellers: **${data.total_sellers}**\n- This Month: **${data.registered_this_month}**\n- This Week: **${data.registered_this_week}**\n- Today: **${data.registered_today}**\n- Pending Approval: **${data.pending_approval}**`;

    case 'admin_top_sellers':
      if (data.top_sellers?.length) {
        return `**Top Sellers by Completed Orders**\n${data.top_sellers.map((s, i) => `${i + 1}. **${s.display_name}** — ${s.completed_orders} completed orders, ${fmtMoney(s.total_sales)} sales, ${fmtMoney(s.seller_earnings)} earned`).join('\n')}`;
      }
      if (data.profiles?.length) {
        return `**Approved Sellers (No completed orders yet in Orders table)**\n${data.profiles.map((s, i) => `${i + 1}. **${s.display_name}** — Rating: ${s.rating || 'New'}, Profile orders: ${s.profile_total_orders || 0}`).join('\n')}`;
      }
      return '**Top Sellers**: No seller order data available yet.';

    case 'admin_pending_withdrawals':
      return data.count
        ? `**Pending Withdrawals (${data.count} · Total ${fmtMoney(data.total_amount)})**\n${data.withdrawals.slice(0, 10).map((w) => `- ${w.method.toUpperCase()} — Gross ${fmtMoney(w.amount)} (Net ${fmtMoney(w.net_amount)}) · Status: ${w.status}`).join('\n')}\n_Reminder: All Pakistani debit card / IBAN / JazzCash / EasyPaisa / Wise payouts require owner review before settlement._`
        : '**Pending Withdrawals**: 0 pending requests right now.';

    case 'admin_pending_verifications':
      return `**Pending Verifications**\n- Sellers awaiting approval: **${data.pending_sellers?.length || 0}**${data.pending_sellers?.length ? '\n' + data.pending_sellers.slice(0, 5).map((s) => `  - ${s.display_name} (${s.country || 'N/A'})`).join('\n') : ''}\n- Company (LLC/LTD) applications: **${data.pending_companies?.length || 0}**${data.pending_companies?.length ? '\n' + data.pending_companies.slice(0, 5).map((c) => `  - ${c.legal_name} (${c.entity_type}, ${c.country})`).join('\n') : ''}`;

    case 'admin_payment_failures':
      return `**Payment & Checkout Health**\n- Failed Payments: **${data.failed_payments_count}**\n- Failed Payment Attempts: **${data.failed_attempts_count}**\n- Refund-Pending Orders: **${data.refund_pending_orders_count}**`;

    case 'admin_unusual_orders':
      return `**Order Risk Check**\n- Disputed Orders: **${data.disputed_orders?.length || 0}**\n- Stuck Escrow Orders: **${data.stuck_escrow_orders?.length || 0}**\n- High-Value Orders (≥$1000): **${data.high_value_orders?.length || 0}**`;

    case 'admin_disputes_and_reports':
      return `**Disputes, Reports & Tickets**\n- Open Disputes: **${data.open_disputes?.length || 0}**\n- Open Reports: **${data.open_reports?.length || 0}**\n- Open Support Tickets: **${data.open_support_tickets?.length || 0}**`;

    case 'admin_security_risks':
      return data.open_risk_cases
        ? `**Open Security / Scam Alerts (${data.open_risk_cases})**\n${data.cases.slice(0, 8).map((c) => `- [${c.severity.toUpperCase()}] ${c.summary}`).join('\n')}\n_Note: Flags are allegations requiring human review. No user is banned automatically._`
        : '**Security & Scam Monitor**: No open risk alerts right now.';

    case 'admin_revenue_and_commission':
      return `**Revenue & Commission (USD)**\n- Today: **${fmtMoney(data.today?.sales)}** sales (${data.today?.count || 0} orders, ${fmtMoney(data.today?.commission)} commission)\n- Last 7 Days: **${fmtMoney(data.last_7_days?.sales)}** sales (${data.last_7_days?.count || 0} orders, ${fmtMoney(data.last_7_days?.commission)} commission)\n- This Month: **${fmtMoney(data.this_month?.sales)}** sales (${data.this_month?.count || 0} orders, ${fmtMoney(data.this_month?.commission)} commission)\n- Active Rates: **${Math.round(Number(data.commission_rate || 0.05) * 100)}%** seller commission · **${Math.round(Number(data.service_fee_rate || 0.05) * 100)}%** buyer service fee`;

    case 'admin_system_health': {
      const p = data.providers_ready || {};
      return `**System Health Summary**\n- Guardian Checks: **${data.guardian?.summary?.status || 'checked'}** (${data.guardian?.checks?.length || 0} checks)\n- Unresolved Errors: **${data.unresolved_errors_count}**\n- Failed Emails: **${data.failed_emails}**\n- AI Jobs Needing Reconciliation: **${data.ai_jobs_needing_reconciliation}**\n- Built-in Local AI: **Active (No API Key Required)**\n- Optional External Keys: Gemini=${p.gemini ? 'Yes' : 'Off'}, OpenAI=${p.openai ? 'Yes' : 'Off'}, Anthropic=${p.anthropic ? 'Yes' : 'Off'}, Runway=${p.runway ? 'Yes' : 'Off'}`;
    }

    case 'search_marketplace_gigs':
      return Array.isArray(data) && data.length
        ? `**Matching Marketplace Listings (${data.length})**\n${data.slice(0, 6).map((g) => `- **${g.title}** — From ${fmtMoney(g.packages?.basic?.price)} (${g.packages?.basic?.days || 3}d) · Rating: ${g.rating || 'New'} · Link: ${g.url}`).join('\n')}`
        : '**Marketplace Search**: No published listings matched your exact query yet. Try broadening your keyword or budget.';

    case 'compare_sellers':
      return Array.isArray(data) && data.length
        ? `**Approved Seller Comparison**\n${data.slice(0, 5).map((s) => `- **${s.display_name}** (${s.level}) — Rating: ${s.rating || 'New'}, Orders: ${s.total_orders || 0}, Verified: ${s.is_verified ? 'Yes' : 'No'}, Profile: ${s.profile_url}`).join('\n')}`
        : '**Seller Comparison**: No approved sellers found yet.';

    case 'get_my_orders':
      return Array.isArray(data) && data.length
        ? `**Your Recent Orders (${data.length})**\n${data.slice(0, 8).map((o) => `- **${o.order_number}** — ${o.gig_title} (${o.role}) · Status: **${o.status}** · Total: ${fmtMoney(o.total_amount)}`).join('\n')}`
        : '**Your Orders**: You have no orders yet.';

    case 'get_my_wallet':
      return `**Your Wallet (USD)**\n- Available: **${fmtMoney(data.available_balance)}**\n- In Escrow: **${fmtMoney(data.escrow_balance)}**\n- Pending Withdrawal: **${fmtMoney(data.pending_balance)}**\n- Total Earned: **${fmtMoney(data.total_earned)}** · Total Withdrawn: **${fmtMoney(data.total_withdrawn)}**`;

    case 'get_my_withdrawals':
      return Array.isArray(data) && data.length
        ? `**Your Withdrawals (${data.length})**\n${data.slice(0, 6).map((w) => `- ${w.method.toUpperCase()} · Gross ${fmtMoney(w.amount)} (Net ${fmtMoney(w.net_amount)}) · **${w.status}**`).join('\n')}`
        : '**Your Withdrawals**: No withdrawal requests submitted yet.';

    case 'get_my_seller_analytics':
      return `**Your Seller Analytics**\n- Profile Status: **${data.profile_status}** (Level: ${data.level})\n- Listings: **${data.published_gigs}** published / ${data.total_gigs} total\n- Impressions: **${data.total_impressions}** · Clicks: **${data.total_clicks}**\n- Orders: **${data.orders_completed}** completed, **${data.orders_active}** active, **${data.orders_disputed}** disputed\n- Available Balance: **${fmtMoney(data.available_balance)}** · Escrow: **${fmtMoney(data.escrow_balance)}**`;

    case 'get_my_listings':
      return Array.isArray(data) && data.length
        ? `**Your Listings (${data.length})**\n${data.slice(0, 8).map((g) => `- **${g.title}** — ${g.status} · From ${fmtMoney(g.basic_price)} · Orders: ${g.total_orders}`).join('\n')}`
        : '**Your Listings**: You have not created any gigs yet. Try **Create with AI** in `/seller/gigs/new`.';

    case 'get_platform_policies': {
      const s = data.live_settings || {};
      const comm = Math.round(Number(s.commission_rate ?? 0.05) * 100);
      const fee = Math.round(Number(s.service_fee_rate ?? 0.05) * 100);
      const minWd = s.min_withdrawal ?? 10;
      return `**FreelanceHub Policies & Payout Guide**\n- Customers pay in **USD** via configured gateways (PayPal, Stripe, or Platform Wallet). Funds stay protected in **escrow** until delivery is approved.\n- Fees: **${comm}%** seller commission · **${fee}%** buyer service fee · Minimum withdrawal: **$${minWd}**.\n- **Pakistan Seller Withdrawals**: Customers pay in USD. Sellers in Pakistan can withdraw via **Pakistani Bank / Debit Card-linked IBAN (PK...)**, **Raast**, **JazzCash**, **EasyPaisa**, **SadaPay**, **NayaPay**, **Wise**, or **manual transfer** (never paste raw 16-digit card numbers — use IBAN, Raast ID, or wallet number!).\n- **Ads & Marketing**: Sellers and the Owner can each link their **own** ad account (Meta / TikTok / Google Ads) inside AI Hub / Admin Command Centre.\n- **Safety**: Never share passwords, OTPs, or card CVVs in chat.`;
    }

    default:
      return '';
  }
}

export function shouldSearchMarketplace(rawText) {
  const lower = String(rawText || '').toLowerCase();
  const isCreativeOrDraft =
    /(complete|full package|sab bana|sab kuch|launch kit|all in one|proposal|cover letter|client reply|buyer message|reply likho|message draft|ad copy|ad campaign|meta ads|facebook ads|tiktok ads|google ads|marketing plan|promote|grow sales|sales barhao|customers laao|image prompt|image concept|logo.*prompt|logo.*concept|pic\b|picture|tasveer|photo|video script|storyboard|reel script|gig listing draft|listing draft|gig bana|listing bana|website plan|site bana|portfolio site)/i.test(lower) ||
    (/\b(make|create|generate|draft|write|build|likho|banao|bana do|bana kar)\b/i.test(lower) &&
      /\b(image|pic|picture|photo|logo|banner|thumbnail|poster|video|reel|shorts|script|storyboard|listing|gig|website|landing page|site|code|html|css|react|node|express|api|snippet|component|proposal|ad|campaign|plan|kit)\b/i.test(lower) &&
      !/\b(find|search|recommend|suggest|best|top|dikhao|dhundo|talash|hire|compare)\b/i.test(lower));
  if (isCreativeOrDraft) return false;
  return /(find|search|recommend|suggest|best|top|compare|hire|browse|gig|gigs|service|services|freelancer|seller|designer|developer|editor|writer|dhundo|talash|dikhao|batao|chahiye|vtuber|live2d|logo|website|web|seo|marketing|video|audio|voice|flutter|python|shopify|wordpress)/.test(lower);
}

export function localBrainChat({ message, toolCalls = [], user, lang = 'en' }) {
  const lower = String(message || '').toLowerCase();
  const sections = toolCalls.map((c) => formatToolSection(c, lang)).filter(Boolean);

  if (sections.length) {
    const intro =
      lang === 'roman_ur'
        ? 'Main aapke live FreelanceHub database se asli data nikaal laya hoon (Built-in AI — koi API key zaroori nahi):'
        : lang === 'ur'
          ? 'میں نے آپ کے لائیو FreelanceHub ڈیٹا بیس سے اصل معلومات حاصل کر لی ہیں (بلٹ اِن AI — کسی API کلید کی ضرورت نہیں):'
          : 'Here is what I found directly in your live FreelanceHub database (Built-in AI — no API key required):';
    const outro =
      lang === 'roman_ur'
        ? '\n\n**Agla step kya karna hai?** Aap mujh se keh sakte hain: "pending withdrawals dikhao", "payment failures check karo", "system health check karo", "mera wallet", ya "new gig draft banao".'
        : '\n\n**Next steps:** Ask me about pending withdrawals, payment failures, seller registrations, system health, security alerts, Pakistani debit-card/IBAN payouts, PayPal setup, or creating a gig/website/brief.';
    return `${intro}\n\n${sections.join('\n\n')}${outro}`;
  }

  // Image / Pic / Logo / Thumbnail / Banner request
  if (/(pic|picture|image|photo|tasveer|logo|banner|thumbnail|poster|flyer|design banao|art banao)/.test(lower) && !/(find|search|recommend|suggest|best|top|gig|service|dikhao|dhundo|chahiye.*designer|hire)/.test(lower)) {
    const cleanTopic = String(message).replace(/\b(make|create|generate|banao|bana do|mujhe|a|an|for|me|image|pic|picture|photo|tasveer|prompt|concept|please)\b/gi, '').replace(/\s+/g, ' ').trim() || 'modern FreelanceHub service visual';
    const topic = cleanTopic.slice(0, 90);
    return lang === 'roman_ur'
      ? `**AI Image & Design Blueprint: ${topic}**\n- **Ready Prompt**: _"Clean commercial visual of ${topic}, crisp studio lighting, balanced composition, modern minimal background, high contrast focal point, no watermark, no blurry text."_\n- **Suggested Palette**: Emerald \`#059669\` · Deep Slate \`#0f172a\` · Crisp White \`#f8fafc\`\n- **Best Ratio**: \`1:1\` (logo/avatar) · \`16:9\` (gig cover/YouTube thumbnail) · \`4:5\` (Instagram/Meta ad)\n- **Direct Render**: Live \`.png\` image render ke liye [Creative Studio](/assistant) kholein (requires \`OPENAI_API_KEY\` ya \`GEMINI_API_KEY\` + \`GEMINI_IMAGE_MODEL\`). FreelanceHub kabhi fake image ko real AI output ke tor par show nahi karta.`
      : `**AI Image & Design Blueprint: ${topic}**\n- **Studio Prompt**: _"Clean commercial visual of ${topic}, crisp studio lighting, balanced composition, modern minimal background, high-contrast focal point, zero watermarks."_\n- **Recommended Palette**: Emerald \`#059669\` · Deep Slate \`#0f172a\` · Crisp White \`#f8fafc\`\n- **Aspect Ratio**: \`1:1\` (logo/avatar) · \`16:9\` (gig banner/thumbnail) · \`4:5\` (social ad)\n- **Render Image**: Open [Creative Studio](/assistant) to render a real PNG once an image provider key (\`OPENAI_API_KEY\` or \`GEMINI_API_KEY\` + \`GEMINI_IMAGE_MODEL\`) is active.`;
  }

  // Video / Reel / Promo Clip request
  if (/(video|reel|shorts|clip|animation|promo|intro|storyboard|script)/.test(lower) && !/(find|search|recommend|suggest|best|top|gig|service|dikhao|dhundo|hire.*editor)/.test(lower)) {
    const cleanTopic = String(message).replace(/\b(make|create|generate|banao|bana do|mujhe|a|an|for|me|video|reel|shorts|promo|clip|script|storyboard|please)\b/gi, '').replace(/\s+/g, ' ').trim() || 'FreelanceHub service showcase';
    const topic = cleanTopic.slice(0, 90);
    return lang === 'roman_ur'
      ? `**AI Video Storyboard & Script (30s Reel/Ad): ${topic}**\n- **Scene 1 (0–4s Hook)**: Bold headline text on screen — _"Need ${topic} without the hassle?"_\n- **Scene 2 (4–14s Problem/Solution)**: Show clean workflow, fast communication, and milestone delivery.\n- **Scene 3 (14–23s Trust)**: Highlight USD escrow protection, verified sellers, and clear pricing packages.\n- **Scene 4 (23–30s CTA)**: _"Order securely today on FreelanceHub."_\n- **Roman Urdu Voiceover**: _"${topic} chahiye? FreelanceHub par verified experts se kaam karwayein — safe USD escrow aur transparent packages ke sath!"_\n- **Direct Render**: Actual \`.mp4\` video render ke liye [Creative Studio](/assistant) kholein (requires \`GEMINI_VIDEO_MODEL\` ya \`RUNWAY_API_KEY\`). Fake video kabhi nahi banai jaati.`
      : `**AI Video Storyboard & Script (30s Promo/Reel): ${topic}**\n- **0–4s Hook**: On-screen text — _"Need ${topic} done right?"_\n- **4–14s Value**: Fast showcase of deliverables, clean revisions, and clear timeline.\n- **14–23s Trust**: Highlight verified FreelanceHub sellers and USD escrow protection.\n- **23–30s CTA**: _"Start your order securely on FreelanceHub."_\n- **Render Video**: Open [Creative Studio](/assistant) to render real MP4 video when \`GEMINI_VIDEO_MODEL\` or \`RUNWAY_API_KEY\` is configured.`;
  }

  if (/(complete|full package|sab bana|sab kuch|everything|launch kit|gig.*video.*image|all in one)/.test(lower)) {
    const draft = localBrainListing({ idea: message });
    const topic = draft.title.replace(/^I will\s+/i, '');
    return `**Complete FreelanceHub Launch Kit (Built-in AI)**\n\n### 1. Gig Listing Draft\n- **Title**: ${draft.title}\n- **Category**: \`${draft.category_id}\`\n- **SEO Title**: ${draft.seo_title}\n- **Tags**: ${draft.tags.join(', ')}\n- **Basic**: $${draft.packages.basic.price} (${draft.packages.basic.delivery_days}d, ${draft.packages.basic.revisions} rev)\n- **Standard**: $${draft.packages.standard.price} (${draft.packages.standard.delivery_days}d, ${draft.packages.standard.revisions} rev)\n- **Premium**: $${draft.packages.premium.price} (${draft.packages.premium.delivery_days}d, ${draft.packages.premium.revisions} rev)\n- **Top FAQs**: ${draft.faq.map((f) => f.question).join(' · ')}\n\n### 2. Image / Gig Cover Prompt\n- _"Commercial studio visual for ${topic}, deep slate \`#0f172a\` and emerald \`#059669\` palette, crisp focal subject, clean space for headline, 16:9 gig cover ratio, zero watermarks."_\n\n### 3. 30s Promo Video Script\n- **0–4s Hook**: _"Need ${topic} delivered right the first time?"_\n- **4–14s Value**: Fast showcase of deliverables, clear revisions, and milestones.\n- **14–23s Trust**: Highlight verified sellers & USD escrow protection.\n- **23–30s CTA**: _"Book securely today on FreelanceHub."_\n\n### 4. Meta / TikTok Ad Copy\n- **Headline**: _"${topic} — Verified Experts, Safe USD Escrow"_\n- **Primary Text**: _"Skip guesswork. Clear USD packages, fast chat, and escrow protection from start to delivery."_\n\n### 5. Website Hero Copy\n- **Headline**: _"${topic}"_\n- **CTA**: Browse Services & Order Securely\n\n**Next Actions**: [Open Create Gig (AI Mode)](/seller/gigs/new) · [Launch Website Studio](/seller/website) · [Creative Studio](/assistant)`;
  }

  // Gig / Listing creation request
  if (/(gig|listing|service draft|gig banao|listing banao|sell)/.test(lower) && /(make|create|write|generate|draft|banao|bana do|new)/.test(lower)) {
    const draft = localBrainListing({ idea: message });
    return `**Ready-to-Use Gig Listing Draft (Built-in AI)**\n- **Title**: ${draft.title}\n- **Category**: \`${draft.category_id}\`\n- **Tags**: ${draft.tags.join(', ')}\n- **Basic**: $${draft.packages.basic.price} · ${draft.packages.basic.delivery_days}d · ${draft.packages.basic.revisions} rev\n- **Standard**: $${draft.packages.standard.price} · ${draft.packages.standard.delivery_days}d · ${draft.packages.standard.revisions} rev\n- **Premium**: $${draft.packages.premium.price} · ${draft.packages.premium.delivery_days}d · ${draft.packages.premium.revisions} rev\n\n**Next Step**: [Open Create Gig (AI Mode)](/seller/gigs/new) to auto-fill description, SEO, FAQs, and publish!`;
  }

  if (/(code|snippet|component|html|css|express|api endpoint|website code|react code)/.test(lower) && /(make|create|write|build|generate|banao|give|likho)/.test(lower)) {
    const topic = String(message).replace(/\b(make|create|write|build|generate|banao|give|likho|code|for|a|an|me|please)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'FreelanceHub Service Card';
    return `**Ready-to-Copy React + Tailwind Component (${topic})**\n\`\`\`jsx\nexport function ServiceCard({ title = "${topic}", price = 35, days = 3 }) {\n  return (\n    <div className="rounded-2xl border p-5 bg-white shadow-sm space-y-2">\n      <h3 className="font-semibold text-gray-900">{title}</h3>\n      <p className="text-sm text-gray-500">Delivery in {days} days · USD Escrow</p>\n      <div className="flex items-center justify-between pt-2">\n        <span className="font-bold text-emerald-700">\${price}</span>\n        <button className="px-4 py-1.5 rounded-lg bg-gray-900 text-white text-sm">Order Now</button>\n      </div>\n    </div>\n  );\n}\n\`\`\`\nFor a full live published website with no coding needed, open [AI Website Studio](/seller/website).`;
  }

  // Website builder request
  if (/(website|landing page|portfolio site|storefront|site banao)/.test(lower) && /(make|create|build|generate|banao|bana do|new)/.test(lower)) {
    return lang === 'roman_ur'
      ? `**AI Website Plan Ready!**\n- **Hero Section**: Headline + concise value offer + Browse Services CTA\n- **Services Grid**: Linked directly to your live FreelanceHub gigs (USD escrow)\n- **FAQ & Contact**: Clear answers + secure FreelanceHub inbox button\n- **Open Builder**: [Launch AI Website Studio](/seller/website) par jaake ek click me website banao, theme badlo (Dark Purple, Ocean, Emerald, Minimal), aur live publish karo!`
      : `**AI Website Blueprint Ready!**\n- **Hero**: Clear headline, subheading, and Browse Services CTA\n- **Services & Portfolio**: Synced directly with your published FreelanceHub gigs\n- **FAQ & Contact**: Escrow trust details + secure FreelanceHub inbox button\n- **Launch**: Open [AI Website Studio](/seller/website) to generate, edit with AI, preview, and publish instantly!`;
  }

  // Helpful conversational answers for common questions even when no DB tool matches
  if (/(paypal|stripe|gateway|payment|checkout|debit card|credit card|bank card|pakistan|withdraw|jazzcash|easypaisa|sadapay|nayapay|iban)/.test(lower)) {
    return lang === 'roman_ur'
      ? `**Payments & Pakistani Withdrawals Guide**\n1. **Customer Payment (USD)**: Owner apna **PayPal** (` + '`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_CHECKOUT_ENABLED=true`' + `) ya **Stripe** (` + '`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`' + `) server environment me add karega. Buyers hamesha USD me pay karte hain aur paise escrow me mehfooz rehte hain.\n2. **Seller Withdrawals (Pakistan)**: Pakistani sellers **Bank/Debit Card-linked IBAN (` + '`PK...`' + `)**, **Raast**, **JazzCash**, **EasyPaisa**, **SadaPay**, **NayaPay**, **Wise**, ya **Manual Bank** select kar sakte hain. Security ke liye 16-digit card number kabhi mat maango ya paste mat karo — sirf **IBAN + Bank Name + Account Title** ya Raast/wallet ID use karein.\n3. **Owner Settlement**: Admin panel ke Withdrawals section se pending request verify karke approve aur settle karein.\n\n_Kisi payment API key ki zaroorat nahi jab tak aap live checkout active nahi karte; Built-in AI hamesha kaam karta rahega._`
      : `**Payments, PayPal & Pakistani Withdrawal Guide**\n1. **Customer Checkout (USD)**: When ready, add your Owner PayPal credentials (\`PAYPAL_CLIENT_ID\`, \`PAYPAL_CLIENT_SECRET\`, \`PAYPAL_CHECKOUT_ENABLED=true\`) or Stripe keys in server env variables. Buyers pay in USD with escrow protection.\n2. **Pakistani Seller Withdrawals**: Sellers can withdraw via **Pakistani Bank / Debit Card-linked IBAN (\`PK...\`)**, **Raast**, **JazzCash**, **EasyPaisa**, **SadaPay**, **NayaPay**, **Wise**, or **Manual Transfer**. For PCI security, never enter raw 16-digit card numbers — use IBAN, bank name, account title, Raast ID, or mobile wallet number.\n3. **No Auto-Payouts**: Withdrawals always stay locked until reviewed and settled by the Owner in Admin Withdrawals.`;
  }

  if (!user && /(entire|whole|marketplace|pending withdraw|admin|revenue|payment fail|my order|my wallet|mera order|mera wallet|analytics)/.test(lower)) {
    return lang === 'roman_ur'
      ? `**Private Account / Owner Data ke liye Sign In karein**\nSecurity ke liye orders, wallet balance, revenue, pending withdrawals, aur admin health sirf logged-in authorized accounts ko show hote hain.\n- [Sign In](/login) karke dobara poochein — main turant real database check karke report doonga!\n- Public help, gig recommendations, launch kit, image prompt, video script, ad copy, aur proposal abhi bina login bhi available hain.`
      : `**Sign In Required for Private Account & Admin Data**\nFor security, live orders, wallet balances, revenue, pending withdrawals, and error logs are strictly protected behind authentication.\n- Please [Sign In](/login) and ask again to inspect your authorized live records.\n- Public gig search, launch kits, image prompts, video scripts, ad copy, and proposals work right now without login.`;
  }

  if (/(ad copy|ad campaign|meta ads|facebook ads|tiktok ads|google ads|marketing plan|promote|grow sales|sales barhao|customers laao)/.test(lower)) {
    const topic = String(message).replace(/\b(make|create|write|plan|for|my|banao|ka|ki|ke)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'your FreelanceHub gig';
    return lang === 'roman_ur'
      ? `**Marketing & Ad Campaign Plan: ${topic}**\n- **Hook (Headline)**: _"${topic} — Verified Experts, Safe USD Escrow!"_\n- **Primary Ad Copy**: _"Slow freelancers se pareshan? FreelanceHub par clear packages, fast delivery, aur escrow protection ke sath apna project aaj shuru karein."_\n- **CTA**: **Order Securely Now**\n- **Suggested Test Budget Split (USD)**: 50% Reels/TikTok short video · 30% Meta carousel · 20% Search/Retargeting\n- **Apna Ad Account Add Karein**: [AI Hub → Ad Accounts](/assistant) (Seller aur Owner dono apne alag Meta/TikTok/Google account IDs save kar sakte hain).`
      : `**Marketing & Ad Campaign Blueprint: ${topic}**\n- **Headline Hook**: _"${topic} — Verified Experts, Safe USD Escrow"_\n- **Primary Copy**: _"Skip guesswork. Hire vetted FreelanceHub professionals with transparent USD packages, milestone clarity, and escrow protection."_\n- **CTA Button**: **Start Your Project**\n- **Starter Channel Split**: 50% Short-Form Video (Reels/TikTok) · 30% Meta Carousel · 20% Retargeting\n- **Connect Your Own Ad Account**: Open [AI Hub → Ad Accounts](/assistant) (metadata only — sellers and the owner manage separate accounts).`;
  }

  if (/(proposal|cover letter|client reply|buyer message|reply likho|message draft)/.test(lower)) {
    return `**High-Converting FreelanceHub Proposal Template**\n> Hello! I reviewed your project requirements carefully and can deliver a clean, well-structured result on schedule.\n>\n> **What's Included:**\n> - Clear scope confirmation before starting\n> - Progress update & revision round(s) directly inside FreelanceHub\n> - Final handoff files ready for immediate use\n>\n> All payments stay safe in USD escrow on FreelanceHub. Share your timeline or reference examples and I can send a custom package right away!\n\n_Want instant spam check, summary, or translation? Open [AI Hub → Message & Support AI](/assistant)._`;
  }

  if (/(ad |ads|marketing|meta|tiktok|facebook|google ads|campaign|boost)/.test(lower)) {
    return lang === 'roman_ur'
      ? `**Marketing & Own Ad Accounts Guide**\n- **Sellers** aur **Owner** dono apne **alag ad accounts** (Meta / TikTok / Google Ads) save kar sakte hain.\n- Apna Ad Account ID, label, aur USD currency info [AI Hub → Ad Accounts](/assistant) me save karein — koi access token store nahi hota.\n- Live auto-spend sync sirf tab chalta hai jab aap server env me \`MARKETING_PROVIDER_ENABLED=true\` aur provider API token lagayein.`
      : `**Marketing & Own Ad Accounts Guide**\n- Both **Sellers** and the **Owner** can connect and manage their **own ad account profiles** (Meta, TikTok, or Google Ads) inside [AI Hub → Ad Accounts](/assistant).\n- Only non-secret account metadata (platform, account ID, label, USD currency) is stored in the database.\n- Automated external spend provisioning activates only when you enable \`MARKETING_PROVIDER_ENABLED=true\` with server tokens.`;
  }

  if (/(salam|hello|hi|hey|assalam|aoa|help|kya kar sakte)/.test(lower)) {
    const roleLabel = user?.is_owner ? 'Owner' : user?.is_seller ? 'Seller' : user ? 'Buyer' : 'Guest';
    return lang === 'roman_ur'
      ? `Wa Alaikum Assalam! Main **FreelanceHub AI** hoon (**Built-in Engine — har screen par ready**).\n\nAap **${roleLabel}** mode me hain. Main yeh sab kar sakta hoon:\n- Real gigs & sellers recommend karna (clickable links & USD prices)\n- Live database check: users, sellers, orders, revenue, pending withdrawals, disputes, payment failures\n- Complete **Launch Kit**, **Gig Listing Draft**, **Image Prompt/Design Blueprint**, **Video Storyboard/Script**, **Ad Campaign Plan**, **Proposal**, aur **Website Plan**\n- PayPal, USD checkout, Pakistani IBAN/debit card/Raast/SadaPay/NayaPay withdrawals, aur own ad accounts\n\nKya check karoon ya banaoon aaj?`
      : `Hello! I'm **FreelanceHub AI** — available on every screen!\n\nYou're in **${roleLabel}** mode. I can immediately help with:\n- Live marketplace recommendations (real gigs & approved sellers)\n- Platform & account insights (orders, wallet, revenue, pending withdrawals, security alerts)\n- Complete **Launch Kits**, **Gig Listing Drafts**, **Image Prompts**, **Video Storyboards & Scripts**, **Ad Copy**, **Proposals**, and **Website Blueprints**\n- PayPal/Stripe USD checkout, Pakistani IBAN/Raast/SadaPay/NayaPay withdrawals, and own ad accounts\n\nWhat would you like me to recommend, check, or create?`;
  }

  return lang === 'roman_ur'
    ? `Main aapki baat samajh gaya: _"${String(message).slice(0, 120)}"_\n\nYeh commands try karein:\n- **"Best logo designer gigs dikhao"** / **"Recommend top gigs"**\n- **"Complete launch kit for React websites"** (Gig + Image Prompt + Video Script)\n- **"Make an image prompt for a modern logo"** / **"Make a 30s promo video script"**\n- **"Ad campaign plan for video editing"** / **"Proposal likho"**\n- **"Check my entire marketplace"** / **"Pending withdrawals"** / **"My wallet"**\n- Direct open karein: [Full AI Hub](/assistant) · [Website Studio](/seller/website) · [Create Gig](/seller/gigs/new)`
    : `Got it: _"${String(message).slice(0, 120)}"_\n\nTry any of these right now:\n- **"Recommend top gigs"** / **"Find a logo designer under $100"**\n- **"Complete launch kit for React websites"** (Gig + Image Prompt + Video Script)\n- **"Make an image prompt for a modern brand logo"** / **"Make a 30s promo video script"**\n- **"Ad campaign plan for video editing"** / **"Write a client proposal"**\n- **"Check my entire marketplace"** / **"Show my orders and wallet"**\n- Or jump to [Full AI Hub](/assistant) · [Website Studio](/seller/website) · [Create Gig](/seller/gigs/new)`;
}

export function localBrainListing({ idea, skills = [], category_id = '', target_price = null, categories = [] }) {
  const cleanIdea = String(idea || '').trim();
  const catSlug = category_id && categories.some((c) => c.slug === category_id)
    ? category_id
    : detectBestCategory(cleanIdea, categories);
  const tags = extractTags(cleanIdea, catSlug);
  const skillList = Array.isArray(skills) ? skills.filter(Boolean) : String(skills || '').split(',').map((s) => s.trim()).filter(Boolean);
  const basePrice = target_price && Number(target_price) >= 5 ? Math.round(Number(target_price)) : parsePriceHint(cleanIdea, 35);
  const stdPrice = Math.max(basePrice * 2, basePrice + 25);
  const premPrice = Math.max(basePrice * 4, stdPrice + 50);

  const topicClean = cleanIdea.replace(/^i\s+will\s+/i, '').replace(/[.!?]+$/, '').slice(0, 68);
  const title = `I will ${topicClean.charAt(0).toLowerCase()}${topicClean.slice(1)}`.slice(0, 80);
  const description = [
    `Need reliable help with ${topicClean}? I deliver clean, structured work tailored strictly to your project requirements.`,
    '',
    'What you can expect:',
    '- Clear scope confirmation before starting work',
    '- Responsive communication directly on FreelanceHub',
    '- Organized deliverables ready for immediate review',
    '- Full escrow protection until you approve the completed delivery',
    skillList.length ? `\nSkills & Tools: ${skillList.join(', ')}` : '',
    '\nSend a message before ordering if you have custom requirements or a tight deadline.',
  ].filter(Boolean).join('\n');

  return {
    title,
    description,
    category_id: catSlug,
    tags,
    seo_title: title.slice(0, 60),
    seo_description: `Hire a FreelanceHub specialist for ${topicClean}. Clear USD packages, escrow protection, and responsive revisions.`.slice(0, 155),
    faq: [
      { question: 'What do you need from me to get started?', answer: 'Please share your project goal, any reference examples, brand preferences, and preferred deadline through the order requirements form.' },
      { question: 'How are payments protected?', answer: 'All orders are processed in USD through FreelanceHub escrow and released only after you approve the delivery.' },
      { question: 'Can I request a custom quote?', answer: 'Yes! Message me inside FreelanceHub and I can send a custom invoice tailored to your exact scope.' },
    ],
    requirements: [
      { question: 'Describe your project goals and deliverables clearly.', type: 'text', required: true },
      { question: 'Upload any reference files, brand assets, or notes (optional).', type: 'file', required: false },
    ],
    packages: {
      basic: {
        name: 'Basic',
        description: `Essential scope for ${topicClean.slice(0, 45)}`,
        price: basePrice,
        delivery_days: 3,
        revisions: 1,
        features: ['Core deliverable', '1 revision round', 'FreelanceHub escrow protection'],
      },
      standard: {
        name: 'Standard',
        description: 'Expanded scope with priority delivery and extra polish',
        price: stdPrice,
        delivery_days: 5,
        revisions: 3,
        features: ['Complete core + enhanced scope', '3 revision rounds', 'Source/editable files where applicable'],
      },
      premium: {
        name: 'Premium',
        description: 'Full end-to-end package with priority support',
        price: premPrice,
        delivery_days: 7,
        revisions: 5,
        features: ['Full comprehensive deliverable', '5 revision rounds', 'Priority communication & handoff guide'],
      },
    },
    pricing_rationale: `Suggested tiers (${fmtMoney(basePrice)} / ${fmtMoney(stdPrice)} / ${fmtMoney(premPrice)}) keep entry pricing accessible while scaling cleanly for expanded scope and revisions. Adjust prices to match your real experience.`,
  };
}

export function localBrainBrief({ idea, budget, deadline_days, category_id, categories = [] }) {
  const cleanIdea = String(idea || '').trim();
  const catSlug = category_id || detectBestCategory(cleanIdea, categories);
  const parsedBudget = parsePriceHint(budget || cleanIdea, 150);
  const deadline = deadline_days ? Math.max(1, Math.min(365, Number(deadline_days))) : parseDaysHint(cleanIdea, 7);
  const skills = extractTags(cleanIdea, catSlug);
  const shortTitle = cleanIdea.replace(/[.!?]+$/, '').slice(0, 80);

  return {
    title: shortTitle.charAt(0).toUpperCase() + shortTitle.slice(1),
    description: `Project Overview:\n${cleanIdea}\n\nPlease include relevant samples, estimated timeline, and a clear milestone breakdown in your proposal. Keep all communication and USD escrow payments on FreelanceHub.`,
    category_id: catSlug,
    budget_min: Math.max(10, Math.round(parsedBudget * 0.7)),
    budget_max: Math.max(20, Math.round(parsedBudget * 1.25)),
    deadline_days: deadline,
    skills,
    deliverables: [
      'Initial concept / plan for buyer approval',
      'Completed primary deliverable matching project scope',
      'Final handoff files & brief usage notes',
    ],
    requirements: 'Attach references, target audience details, and any existing assets after hiring.',
  };
}

export function localBrainWebsiteEdit(site, instruction) {
  const lower = String(instruction || '').toLowerCase();
  let theme = site.theme || 'studio';
  if (/dark|purple|night|violet|cyber/.test(lower)) theme = 'dark_purple';
  else if (/ocean|blue|sky|water/.test(lower)) theme = 'ocean';
  else if (/emerald|green|nature|mint/.test(lower)) theme = 'emerald';
  else if (/minimal|clean|white|simple|mono/.test(lower)) theme = 'minimal';
  else if (/classic|corporate|formal|navy/.test(lower)) theme = 'classic';
  else if (/studio|default/.test(lower)) theme = 'studio';

  const sections = JSON.parse(JSON.stringify(site.pages?.[0]?.sections || []));
  const niche = String(instruction).replace(/(use|switch to|make it|change|theme|dark|purple|ocean|blue|emerald|green|minimal|classic|studio|please)/gi, '').trim().slice(0, 120);

  if (sections.length > 0 && sections[0].type === 'hero' && niche.length >= 4) {
    sections[0].subheading = `${niche.charAt(0).toUpperCase() + niche.slice(1)} — FreelanceHub Verified Workspace`;
    if (/rewrite|update|hero|heading|headline/.test(lower)) {
      sections[0].heading = niche.slice(0, 80);
    }
    sections[0].body = `Professional services focused on ${niche}. Every project runs securely in USD with FreelanceHub escrow protection.`;
  }
  if (/contact|hire|book/.test(lower)) {
    const contact = sections.find((s) => s.type === 'contact');
    if (contact) {
      contact.button_text = 'Start Project on FreelanceHub';
      contact.button_link = '/inbox';
    }
  }
  if (/faq/.test(lower) && !sections.some((s) => s.type === 'faq')) {
    sections.push({
      id: 'sec-faq-ai',
      type: 'faq',
      heading: 'Frequently Asked Questions',
      subheading: 'Quick answers before ordering',
      body: '',
      button_text: '',
      button_link: '',
      items: [{ title: 'How do payments work?', description: 'All payments are handled safely in USD through FreelanceHub escrow.' }],
    });
  }

  return {
    theme,
    title: site.title,
    seo_description: `${site.title} — ${niche || site.business_type}. Order securely on FreelanceHub with USD escrow protection.`.slice(0, 260),
    sections,
  };
}

export function localBrainMessaging({ action, text = '', target_language = 'English' }) {
  const clean = String(text || '').trim();
  const isSpam = detectSpam(clean);
  const offPlatform = /\b(whatsapp|telegram|signal|snapchat|wire transfer|western union|crypto wallet|gmail\.com|yahoo\.com|jazzcash direct|easypaisa direct|pay outside)\b/i.test(clean);
  const credRisk = SENSITIVE_RE.test(clean);
  const safety_check = { rule_flagged: isSpam, off_platform_contact: offPlatform, credential_request: credRisk };

  if (action === 'spam_check') {
    return {
      action,
      ...safety_check,
      result: offPlatform || credRisk || isSpam
        ? 'Warning: Possible off-platform contact, payment, or sensitive-data request detected. Keep all messages and USD payments inside FreelanceHub for escrow protection.'
        : 'Looks clean: no obvious off-platform payment, phishing, or credential-sharing phrases detected.',
      notice: 'Built-in advisory check only — requires human review before any enforcement.',
    };
  }

  if (action === 'summarize') {
    const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
    const bullets = sentences.slice(0, 5).map((s) => `- ${s.slice(0, 180)}`);
    const amounts = clean.match(/\$\s?\d+(?:\.\d{1,2})?/g);
    const out = [
      '**Conversation Summary (Built-in AI)**',
      ...(bullets.length ? bullets : ['- No clear sentences found to summarize.']),
      amounts ? `- Mentioned amounts: ${[...new Set(amounts)].join(', ')}` : '- Mentioned amounts: None specified',
      '_Reminder: Only accepted FreelanceHub invoices represent official payment agreements._',
    ].join('\n');
    return { action, result: out, safety_check };
  }

  if (action === 'tone') {
    const polished = clean
      .replace(/\b(asap|urgent!!!|now!+)\b/gi, 'when convenient')
      .replace(/!{2,}/g, '.')
      .trim();
    return {
      action,
      result: `Polished draft:\n"Hi, ${polished.charAt(0).toLowerCase()}${polished.slice(1)}${polished.endsWith('.') ? '' : '.'} Please let me know if you have any questions — happy to keep everything updated here on FreelanceHub."`,
      safety_check,
    };
  }

  if (action === 'translate') {
    return {
      action,
      result: `Built-in AI note: Full free-form translation into ${target_language} improves significantly with an optional external LLM key. Original text preserved safely:\n\n"${clean}"`,
      safety_check,
    };
  }

  // suggest
  const drafts = [
    `1. "Thank you for your message! I've reviewed your requirements and would be happy to help. Could you confirm your deadline and any reference examples so I can send a clear FreelanceHub invoice?"`,
    `2. "Thanks for reaching out! To keep both of us protected under escrow, let's finalize the scope, timeline, and USD payment directly here on FreelanceHub."`,
  ];
  if (offPlatform || credRisk) {
    drafts.push(`3. (Safety reminder) "For security and escrow protection, I can only communicate and accept payments through FreelanceHub — never via external apps or direct transfers."`);
  }
  return {
    action: 'suggest',
    result: drafts.join('\n\n'),
    safety_check,
    notice: 'Draft suggestions only — review before sending. AI never sends messages automatically.',
  };
}

export function localBrainSupport(question) {
  const q = String(question || '').toLowerCase();
  if (/(paypal|stripe|checkout|pay|usd)/.test(q)) {
    return 'Customers pay in **USD** via PayPal, Stripe, or their FreelanceHub wallet once the Owner enables those gateway credentials in server settings. Payments remain protected in escrow until the buyer approves the completed order.';
  }
  if (/(pakistan|debit|card|iban|jazzcash|easypaisa|sadapay|nayapay|withdraw|payout)/.test(q)) {
    return 'Sellers in Pakistan receive earnings in USD in their FreelanceHub wallet and can request withdrawals via **Pakistani Bank / Debit Card-linked IBAN (`PK...`)**, **Raast**, **JazzCash**, **EasyPaisa**, **SadaPay**, **NayaPay**, **Wise**, or **Manual Transfer**. For security, never enter raw 16-digit card numbers — use IBAN, bank name, account title, Raast ID, or wallet number. Every payout is reviewed by the Owner before settlement.';
  }
  if (/(refund|cancel|dispute)/.test(q)) {
    return 'Refunds default to the buyer\'s FreelanceHub wallet. Original-provider refunds depend on Stripe/PayPal processing. Orders with released escrow require admin reconciliation. Open a human support ticket if you need a dispute review.';
  }
  if (/(ad |ads|marketing|meta|tiktok|google)/.test(q)) {
    return 'Both sellers and the platform Owner can save their own ad account profiles (Meta, TikTok, or Google Ads) inside Marketing Hub. Live external campaign syncing activates only after server API credentials are enabled.';
  }
  if (/(fee|commission|percent|charge)/.test(q)) {
    return 'Default platform pricing is **5% seller commission** and **5% buyer service fee** (adjustable by the Owner between 0% and 50%). Minimum withdrawal defaults to **$10**.';
  }
  return 'I\'m the Built-in FreelanceHub Support AI (no API key required). I can answer questions about **USD PayPal/Stripe checkout, Pakistani IBAN/debit-card/JazzCash/EasyPaisa withdrawals, escrow, refunds, seller verification, fees, and own ad accounts**. For account-specific disputes or payout checks, click **Escalate to Human Support**.';
}
