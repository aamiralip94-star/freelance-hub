# FreelanceHub v3

Start with [SETUP.md](SETUP.md) for configuration, demo credentials, verified behavior and remaining live-provider steps.

This is a source-code delivery with 40 passing automated checks and a successful frontend production build. It has not been certified for production or verified with real charges, payouts, identity checks, ads or email delivery. Never use demo balances or shared demo credentials for real customers.

## Install and run

Use Node.js 22 or newer. Run these commands from this directory:

```text
npm ci --prefix backend
npm ci --prefix frontend
npm run build --prefix frontend
npm test --prefix backend
npm start --prefix backend
```

Copy backend/.env.example to backend/.env and configure a replica-set database and provider credentials first. For a separate development frontend, use npm run dev --prefix frontend. The setup guide explains disposable local demo mode.

## AI

Users pay no AI fee by default. Configure the official OpenAI API or an operator-hosted local Ollama text model. A model is not bundled. Image generation requires an image provider. Advertising budgets and provider/server costs remain separate. UnlimitedGPT browser automation was reviewed and is not included or used.

## Operations

Owner-controlled seller/company approval, scoped admin delegation, hosted identity checks, chat/invoices, verified checkout, reserved withdrawals, refunds, commission controls, safe storefronts, paused ad-provider campaign provisioning, email outbox, risk review and encrypted logical backups are implemented. External integrations require real configuration and provider approvals. Full autonomous money/account management, physical-product fulfillment, automatic Pakistani debit-card payouts and a Shopify-equivalent application ecosystem are not implemented.
