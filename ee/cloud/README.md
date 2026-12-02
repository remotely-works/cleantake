# CleanTake Cloud (`ee/cloud`)

CleanTake Cloud is the Enterprise Edition (EE) multi-tenant control plane, Brand Vault, versioned storyboard canvas, managed voice/planning proxy, 4K render worker, and Slack `#video-pr-updates` PR notifier. It is licensed under [`ee/LICENSE`](../LICENSE) (`LicenseRef-CleanTake-EE`).

## Quick Start (Local)

```bash
cd ee/cloud
cp .env.example .env
npm install
createdb cleantake_cloud
npm run db:migrate
npm run db:seed       # seeds remotely-works + 6 active repos + Remotely/Hindsight/CleanTake brand overrides
npm run dev           # listens on http://127.0.0.1:5300
```

## Stripe Billing ($20/month per seat + 100% Forever Promo Code)

```bash
STRIPE_SECRET_KEY=sk_... PROMO_CODE=REMOTELY100 npm run stripe:setup
```

Copy the printed `STRIPE_PRICE_ID` and `STRIPE_FREE_FOREVER_COUPON_ID` into `.env`. Every org's voice, planning, render, and FigCraft calls are recorded in `usage_events` and gated by `orgs.monthly_spend_cap_cents`.

## Slack PR Video Updates (`#video-pr-updates`)

1. Create a Slack App with `chat:write` scope and invite the bot to `#video-pr-updates`.
2. Set `SLACK_BOT_TOKEN` and `SLACK_DEFAULT_CHANNEL_ID` in `.env` (or per-repo `slack_channel_override`).
3. Completed PR videos post one Block Kit card with thumbnail + **Watch & Review** + **Inspect Storyboard** links, updating in place on retries.

## Verification

```bash
npm test              # real Postgres test suite (auth, brand merge, repo sync, storyboards, billing, proxies, Slack)
npm run typecheck
npm run build
```
