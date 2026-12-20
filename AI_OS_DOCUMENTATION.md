# FreelanceHub AI Operating System — Documentation

## Overview
The FreelanceHub AI Operating System integrates a permission-gated, multi-provider AI layer directly into the existing FreelanceHub marketplace, database, Socket.IO server, seller dashboard, buyer workflow, and owner/admin panel — while preserving existing marketplace pages, escrow/wallet ledgers, Stripe/PayPal flows, and Railway deployment compatibility.

## Key Modules
0. **Built-in Zero-API-Key AI Engine (`backend/src/services/ai-local-brain.service.js`)**
   - Works out of the box with **zero external API keys required** (`provider: 'freelancehub-local-ai'`).
   - Powers Master AI chat (English, Urdu, Roman Urdu with live DB formatting), Seller Gig listing generation, Buyer project briefs, Website Studio editing, Messaging replies/summaries/tone/safety checks, and Support policy answers.
   - External LLM providers (Gemini, OpenAI, Anthropic, Ollama) remain optional upgrades when server env keys are added.
1. **Master AI Assistant (`/assistant` · `/api/ai-os/chat`)**
   - Persistent multi-turn conversations (`AIConversation`, `AIMessage`), archive/history controls, multilingual grounding (English, Urdu, Roman Urdu).
   - Browser Web Speech voice input, file/image/PDF attachments via existing upload pipeline, optional downloadable output export.
   - User-controlled personal memory (`AIMemory`) with enable/disable/delete controls; rejects saving passwords, OTPs, card numbers, or API keys.
2. **Owner Admin AI Command Centre (`${ADMIN_PATH}/ai` · `/api/ai-os/admin/*`)**
   - Live overview across all marketplace modules (`admin_platform_overview`) and capability-gated read-only tools (`admin_sellers_registered`, `admin_top_sellers`, `admin_pending_withdrawals`, `admin_pending_verifications`, `admin_payment_failures`, `admin_unusual_orders`, `admin_disputes_and_reports`, `admin_security_risks`, `admin_revenue_and_commission`, `admin_system_health`).
   - Human Approval Queue (`AIApprovalRequest`): sensitive actions (refunds, payouts, suspensions, role changes, config/code repair patches) always require explicit Owner approval.
   - Business Intelligence reports (`daily`, `weekly`, `monthly`, `sellers`, `buyers`, `revenue`, `commission`, `payments`, `withdrawals`, `disputes`, `listings`, `marketing`, `reviews`, `security`, `ai_usage`) with formula-injection-safe CSV export.
   - Immutable SHA-256 hash-chained `AIAuditLog` with live verification endpoint (`/api/ai-os/admin/audit/verify`).
   - Real-time error telemetry (`AIErrorEvent`) hooked into Express `errorHandler` and `/api/ai-os/telemetry/error`.
   - Owner-only source ZIP downloads (`/api/ai-os/admin/exports/ai-zip`, `/api/ai-os/admin/exports/platform-zip`).
3. **Real-Time Scam & Circumvention Guardian**
   - Asynchronous rule-based scanner on `sendMessage` (`ai-guardian-realtime.service.js`) detects off-platform contact requests, escrow bypass/payment requests, phishing/credential requests, and review manipulation.
   - Preserves deduplicated evidence in `RiskCase` (`source: 'rules'`) and emits real-time `security_alert` Socket.IO events strictly to authenticated `admins` room.
   - Never auto-bans or auto-accuses users.
4. **AI Seller Website Studio (`/seller/website` · `/sites/:slug`)**
   - Isolated per-seller `AIWebsiteProject` builder using safe structured JSON sections (zero raw HTML/script execution).
   - Themes (`studio`, `dark_purple`, `minimal`, `classic`, `ocean`, `emerald`), palette/font controls, undo history, AI edit prompt, desktop/mobile preview, custom domain metadata, draft/publish, view analytics.
5. **Seller Listing AI Generator (`/seller/create-gig` · `/api/ai-os/listings/generate`)**
   - Clean "Create Manually" / "Create with AI" toggle generating title, description, category, tags, SEO, FAQ, requirements, and Basic/Standard/Premium packages for seller review prior to saving/submitting.
6. **Creative Studio (`/api/ai-os/assets/*`)**
   - Real image/video provider integrations only (`OPENAI_API_KEY`, `GEMINI_API_KEY` + `GEMINI_IMAGE_MODEL`/`GEMINI_VIDEO_MODEL`, `RUNWAY_API_KEY`).
   - Never fakes video output with static images. Returns honest HTTP `503` when a media provider is unconfigured.
7. **Buyer Project Briefs & Messaging/Support AI**
   - Structured brief creation/publishing (`AIProjectBrief`).
   - Messaging drafts, translation, summary, tone polish, and safety checks (never auto-sends).
   - Policy-grounded customer support AI with human `SupportTicket` escalation.
8. **Own Ad Accounts (`AdAccount` · `/api/ai-os/ad-accounts`)**
   - Both sellers and the Owner can save/manage their own Meta, TikTok, or Google Ads accounts in AI Hub (`Ad Accounts` tab) and Admin Command Centre (`Payments & Ads` tab).
   - Stores **metadata only** (platform, label, public Account ID, USD currency, notes). Rejects pasting access tokens, API keys, or secrets.
9. **Payments, Owner PayPal & Pakistani Withdrawals (`/api/ai-os/payment-readiness`)**
   - Customers pay in **USD** through Owner-configured PayPal (`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_CHECKOUT_ENABLED=true`, `PAYPAL_ENV=sandbox|live`, `PAYPAL_WEBHOOK_ID`) or Stripe (`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`), protected by escrow until delivery approval.
   - Sellers in Pakistan withdraw via **Pakistani Bank / Debit Card-linked IBAN (`PK...`)**, **Raast**, **JazzCash**, **EasyPaisa**, **SadaPay**, **NayaPay**, **Wise**, or **Manual Transfer**.
   - PCI safeguard: Raw 16-digit debit/credit card numbers are strictly blocked; PayPal/Stripe Connect payouts are blocked for Pakistan accounts.
   - All withdrawals require Owner review and settlement — zero blind auto-payouts or duplicate retries.

## Server Environment Variables (Never Placed in UI)
Add only the keys you want to activate in your server `.env` / Railway variables:
- `GEMINI_API_KEY=` — Google Gemini (`@google/genai` Interactions API)
- `GEMINI_MODEL=gemini-helium` — Default Gemini text model
- `GEMINI_IMAGE_MODEL=` — Optional Gemini image model
- `GEMINI_VIDEO_MODEL=` — Optional Gemini video model (uses `v1beta`)
- `OPENAI_API_KEY=` — OpenAI text & image generation
- `OPENAI_MODEL=gpt-4.1-mini`
- `OPENAI_IMAGE_MODEL=gpt-image-2.5-flare`
- `ANTHROPIC_API_KEY=` — Anthropic Claude text provider
- `ANTHROPIC_MODEL=claude-sonnet-4-20250514`
- `OLLAMA_BASE_URL=http://127.0.0.1:11434` — Local loopback Ollama only
- `OLLAMA_MODEL=`
- `RUNWAY_API_KEY=` — Real video generation via Runway
- `RUNWAY_MODEL=gen3a_turbo`

## Generating Clean ZIP Deliverables
Run from project root:
```bash
python3 scripts/build-zips.py
```
This outputs two secret-free archives into `/exports/`:
1. `exports/freelancehub-ai-module.zip` — AI OS backend/frontend modules, tests, docs, and `.env.example`.
2. `exports/freelancehub-complete.zip` — Complete updated FreelanceHub marketplace source.

Both exclude `node_modules`, `.git`, `.env`, `private/`, `uploads/`, `exports/`, and backup files.

## Security Guarantees
- API keys are never stored in the database, never accepted by `PUT /api/ai-os/admin/config`, and never returned to the frontend.
- Delegated admin capabilities strictly gate every admin AI tool and BI report.
- Sensitive operations never execute automatically from AI chat; they require explicit Owner confirmation via the Human Approval Queue or dedicated verified financial/admin endpoints.
- `AIAuditLog` blocks updates/deletes via Mongoose pre-hooks and maintains a verifiable SHA-256 hash chain.
- CSV report exports escape formula injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
