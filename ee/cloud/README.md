# cleantake

The hosted app is the Enterprise Edition (EE) multi-tenant control plane, Brand Vault, managed voice/planning proxy, 4K render worker, and Slack `#video-pr-updates` PR notifier. It is licensed under [`ee/LICENSE`](../LICENSE) (`LicenseRef-CleanTake-EE`).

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

Copy the printed `STRIPE_PRICE_ID` and `STRIPE_FREE_FOREVER_COUPON_ID` into `.env`. Every org's voice, planning, and render calls are recorded in `usage_events` and gated by `orgs.monthly_spend_cap_cents`.

## Slack PR Video Updates (`#video-pr-updates`)

1. Name the Slack app and bot **cleantake** and upload [the app icon](app/icon.png). Give the bot `chat:write` and `files:write`, then invite it to the channel.
2. Set `SLACK_BOT_TOKEN` and `SLACK_DEFAULT_CHANNEL_ID` in `.env`, or set a per-repository `slack_channel_override`.
3. Each PR gets one Slack post with the MP4 attached for native playback and a **Watch & review** link. Anyone with the link can watch without signing in. The unlisted watch page requests no indexing. The feed and comments require a team login. Delivery retries reuse the post and any completed upload.

## Verification

```bash
npm test              # real Postgres test suite (auth, brand merge, repo sync, storyboards, billing, proxies, Slack)
npm run typecheck
npm run build
```
