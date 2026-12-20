# FreelanceHub v3 — setup aur verified status

20 December 2026. Updated source: `FreelanceHub-v3.zip`. ZIP ko nayi directory mein extract karein; purane v2 package ke bajaye yeh version use karein.

## Abhi kya verify hua

- 40 automated checks pass: payment ownership, webhook signatures, replay protection, wallet precision, escrow, refunds, invoice payment locking, withdrawal reservations, admin permissions, seller/company/identity approval, chat access, uploads, storefront ownership, marketing reservations, backup integrity, signup codes, password-session revocation aur free-user AI.
- Frontend production build pass. Bundle size warning abhi hai; large-scale performance/load testing nahi hua.
- Backend production dependencies aur frontend dependency audit: 0 reported vulnerabilities. Is ka matlab complete penetration test ya “unhackable” certification nahi.
- Browser mein owner admin panel, account settings, free AI configuration aur Add Funds screen dekhi gayi. Add Funds route ab missing nahi; bina Stripe configuration ke woh sahi unavailable message dikhata hai, paisa add nahi karta.
- External providers ko tests mein mock kiya gaya. Koi live charge, bank payout, refund, ID verification, ad campaign activation ya real email delivery execute nahi hui.

## Local website aur demo login

Website: <http://localhost:5173/>. Login: <http://localhost:5173/login>. Owner panel ke liye login ke baad **Admin Panel** kholein. `/admin` bhi protected admin route par redirect karta hai.

| Demo role | Email | Password |
| --- | --- | --- |
| Owner | admin@freelancehub.com | LocalOwnerDemo!2026 |
| Seller | seller@freelancehub.com | LocalSellerDemo!2026 |
| Buyer | buyer@freelancehub.com | LocalBuyerDemo!2026 |

Yeh sirf disposable local demo credentials hain. Demo balances, listings, reviews aur verification statuses fictional hain. Production mein yeh accounts seed na karein. Memory database restart par reset hota hai; is par customer funds na rakhein.

Fresh installation, Node 22 ya newer ke saath:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
Copy-Item backend/.env.example backend/.env
```

Real database ke liye `backend/.env` mein replica-set MongoDB/Atlas URI aur apne JWT secrets dein. Local disposable demo ke liye pehle terminal mein:

```powershell
$env:USE_MEMORY_DB='true'
$env:SEED_DEMO_DATA='true'
npm start --prefix backend
```

Doosre terminal mein `npm run dev --prefix frontend` chalayein. Backend port 5000, frontend 5173. Pehli local run MongoDB test binary download kar sakti hai. Existing database mein demo seeding business records overwrite nahi karti.

## UnlimitedGPT ZIP aur free AI

Di hui `UnlimitedGPT-main.zip` ko inspect kiya gaya, execute/install nahi kiya. Yeh AI model/weights nahi: Python browser automation hai jo ChatGPT website aur personal session-token cookie use karti hai. Dependencies Selenium/undetected-chromedriver hain; source mein old `chat.openai.com` addresses hain. License GPLv3 hai. Is source ko marketplace mein merge nahi kiya aur koi ChatGPT session token collect nahi kiya.

Is ke bajaye backend mein **OpenAI / local Ollama** provider selection add hai. User AI default **free** hai: AI request wallet ya advertising credits deduct nahi karti. Advertising spend alag hai. Abuse prevention ke liye request limits rehti hain; “unlimited ChatGPT clone” ka claim nahi kiya gaya.

Local text AI ke liye [official Ollama](https://docs.ollama.com/api/chat) install karein, apne hardware ke mutabiq licensed model load karein, `ollama list` se us ka exact naam lein, phir backend `.env` mein:

```dotenv
AI_USER_PRICING=free
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=YOUR_INSTALLED_MODEL_NAME
```

Backend restart karein. Ollama isi server par private loopback address par chalna chahiye; public internet par port 11434 expose na karein. Adapter mein structured-response validation, timeout, bounded output aur remote-endpoint rejection hai. Local adapter mock server ke against test hua; is computer par actual Ollama/model installed nahi mila, is liye real local generation abhi verify nahi hui.

OpenAI use karna ho to `AI_PROVIDER=openai`, `OPENAI_API_KEY` aur model configuration set karein. API cost platform owner pay karega. Images ke liye configured OpenAI image provider chahiye; local text model automatically image generation nahi deta. Image generation live test nahi hui.

AI listing/storefront/ad-copy drafts aur scoped account/order guidance de sakti hai. Woh account changes, purchases, bans, refunds ya withdrawals khud execute nahi karti. Conversation risk review human investigation ke liye flags banata hai. Agreed price ki financial authority accepted invoice/server order hai, AI ka guessed amount nahi. Full autonomous account management aur inferred negotiation-summary extraction implement nahi kiye gaye.

## Real email, signup aur Google login

`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` set karein; ya authorized Gmail sender ke liye `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` use karein. Provider par sender/domain authentication aur delivery configuration complete karein. Keys chat, frontend bundle ya public Git mein na dein.

Signup 15-minute OTP banata hai. Maximum five failed code attempts, resend cooldown aur single-use validation hai. Email code identity badge nahi deta. Email unverified ho to purchase, deposit, withdrawal, seller approval aur AI requests block hoti hain. Bina configured mail transport ke app fake “email sent” nahi kehti. Real inbox/spam-folder delivery abhi test karni hai.

New messages, in-app notifications aur core order/transaction/withdrawal status changes durable email outbox mein queue hote hain. Verified recipient ki notification-email setting respect hoti hai; required security/verification mail alag rehti hai. Worker retries failed mail; admin failed outbox review kar sakta hai. Yeh production bulk-mail throughput aur every failure-condition delivery ki guarantee nahi.

[Google Cloud web OAuth client](https://developers.google.com/identity/openid-connect/openid-connect) banayein aur `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` set karein. Local callback: `http://localhost:5173/api/auth/google/callback`; production mein apna HTTPS domain use karein aur Google Console mein exact URI register karein. State, PKCE, nonce aur official Google library se ID-token verification implemented hai. Google keys ke baghair button unavailable rehta hai. Gmail mailbox OAuth aur Google website sign-in alag configuration hain.

Settings mein name, phone, country, language, notification preference, seller-application link aur actual change-password flow hai. Password apni marzi ka choose kar sakte hain, minimum 12 characters / maximum 72 UTF-8 bytes. Password change purani sessions revoke karta hai. Email address change workflow abhi included nahi.

## Payment, commission, refund aur Pakistan withdrawal

Stripe secret/publishable/webhook keys sirf backend environment mein configure karein. Signed webhook endpoint: `/api/payments/stripe/webhook`. Handle kiye jane wale events: `payment_intent.succeeded`, `payment_intent.payment_failed`, `refund.updated`, aur enabled Stripe Identity verification-session events. Provider par exact event subscriptions configure karein. Pehle Stripe test-mode card flows, delayed confirmation, duplicate webhook aur failed attempt/retry check karein; phir apne approved live account par controlled end-to-end settlement check karein.

PayPal ke liye separate client credentials, webhook ID aur checkout enable flag chahiye. PayPal checkout/refund aur payout products ki approval alag ho sakti hai. PayPal endpoint `/api/payments/paypal/webhook` provider verification karta hai.

Default platform commission 5%; owner authorized finance admin se seller-specific 0–50% set kar sakta hai. Accepted invoices/payment quotes apni agreed split retain karte hain. Order complete hone par commission owner ke **platform wallet** mein record hota hai; iska matlab automatic bank deposit nahi. Stripe/PayPal fees aur bank/FX fees alag hain.

Withdrawal request pehle admin investigation ke paas jati hai. Reserved balance dobara spend nahi hota. Admin approval aur actual settlement alag statuses hain; uncertain provider result funds hold karta hai, blind retry nahi. Bank/manual request approve karne se bank transfer khud nahi hota: actual approved payout channel se transfer karke evidence/reference ke baad settlement confirm karna hota hai.

**Pakistani debit card par automatic withdrawal implement/verify nahi hui.** [Stripe ki country/rail availability](https://stripe.com/money-management/availability) mein Pakistan PKR SWIFT wire recipient rail listed hai, lekin Global Payouts alag product hai; is app mein us ka adapter abhi nahi. US/UK business ke approved provider/product aur recipient onboarding par eligibility depend karegi. [Stripe international-payout guidance](https://support.stripe.com/questions/pay-out-to-connected-accounts-in-other-countries) bhi Connect aur Global Payouts ko alag batati hai. US/UK card acceptance se Pakistani seller ka debit-card payout automatically enable nahi hota.

Refund default buyer wallet credit ho sakta hai; authorized admin original provider refund request bhi kar sakta hai. Pending external refund ko settled nahi dikhaya jata. Refund/release operations business rules se restricted hain; completed/released transactions ke liye unlimited reversal ka claim nahi.

Is liye abhi “customer ke real paisay owner/seller ke bank mein aa gaye” verify nahi hua. Aapke live credentials aur controlled real settlement test ke baghair yeh claim nahi kiya ja sakta.

## Seller, owner aur marketing features

Seller approval mein verified email, hosted Stripe document/selfie result, aur LLC/LTD details hon to company review gate hai. Stripe Identity activate karke `STRIPE_IDENTITY_ENABLED=true` set karein. Admin raw ID/selfie files ke bajaye provider result review karta hai. Fake AI liveness ya automatic real-person certification nahi banayi gayi.

Owner limited admins delegate kar sakta hai; capabilities backend par enforced hain. Company/seller approvals, scoped investigations/chat, reports, suspension controls, identity-gated badge, commission override aur listing rank/editor pick tools available hain. Admin fabricated customer reviews nahi banata; review completed actual order se linked hota hai. Owner transfer ke liye explicit server-side migration chahiye.

Production owner banane ke liye pehle apna normal verified account banayein; phir backend environment mein `OWNER_EMAIL` set karke `npm run owner:bootstrap --prefix backend` run karein. Production ka koi shared/default admin password nahi.

Seller storefronts approved seller ki apni listings ko existing checkout se sell karti hain. Safe templates, portfolio images aur listing videos supported hain. Yeh arbitrary Shopify apps/custom code hosting ya physical-product inventory, shipping aur tax engine nahi. Categories database/admin se manage hoti hain.

Meta/TikTok USD advertiser credentials aur provider approval ke saath budget reserve + admin approval + **paused campaign container** integration hai. Creatives, ad groups aur activation advertiser dashboard mein complete karni hain. Real metrics provider se sync ho sakte hain. End-to-end autonomous live ad creation/placement abhi complete nahi aur ads free nahi hote.

## Publish kahan karein

API/React ke liye [Render Node web service](https://render.com/docs/deploy-node-express-app) aur [MongoDB Atlas](https://www.mongodb.com/docs/atlas/) ek workable setup hai. Production build command:

```text
npm ci --prefix backend && npm ci --prefix frontend && npm run build --prefix frontend
```

Start: `npm start --prefix backend`. Set `NODE_ENV=production`, real `MONGODB_URI`, `CLIENT_URL=https://YOUR-DOMAIN`, two separate strong JWT secrets, `SEED_DEMO_DATA=false`, `USE_MEMORY_DB=false`, correct proxy configuration aur provider secrets. Database network access ko service ke authorized egress tak restrict karein. Source mein actual `.env` commit na karein.

Uploads aur encrypted backups ke liye durable private storage/persistent disk configure karein; ephemeral hosting filesystem par depend na karein. Current local backup includes logical DB records + local upload files; external Cloudinary media separately back up karein. `BACKUP_ENCRYPTION_KEY` 32 random bytes ka base64 ho, aur key backup se alag rakhein. Included `verify-backup.js` integrity check karta hai; tested full restore procedure abhi included nahi.

Self-hosted Ollama chahiye to adequate CPU/GPU wala VM/VPS aur isi host par private model process chahiye; ordinary shared web-service deployment mein model automatically nahi aata. Model/API cost, hosting, email delivery, payment processing aur advertising operator expenses hain.

Public launch se pehle actual provider approvals, mail/inbox delivery, Google redirect, identity checks, charge/refund/bank settlement, backup restore, monitoring, load tests aur independent security review complete karein. Domain/hosting par publish abhi nahi kiya gaya; kisi account par spend nahi kiya.
