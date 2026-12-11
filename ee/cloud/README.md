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

## Vercel previews

The `remotely-works/cleantake-cloud` Vercel project builds from the Git repository with **Root Directory** set to `ee/cloud` and the Next.js preset. The repository root is not the Next.js package. Use Preview deployments to verify PRs without changing `app.cleantake.dev`.

## Branding (`brand.json`)

Each organization has one brand file. Its sections are `name`, `theme`, `tokens`, `voice`, `cta` and `policy`. A repository with its own style has a second file that holds only the keys it overrides; every other key is inherited, so `GET /v1/org/config?repo=owner/name` returns the two layered. Positioning (one-liner, promise, audience, problem, differentiators, use cases) is the exception: each brand sets its own and a repository never inherits the company's.

**Branding** in the workspace renders the file as a brand sheet under a live title card: color swatches, type specimens, and positioning, voice and call to action as text. Each section has an Edit button that opens only its fields, and each repository value shows whether it is inherited or overridden. The `brand.json` tab shows the same file as text to edit, copy or download. Both views write the same document, and `lib/brand-file.mjs` validates it on every save: `BRAND_SECTIONS` there lists the fields the editor draws. Keys it does not list are kept as custom tokens.

The seed brands in `db/brands/*.json` use the same format.

The hosted PR-video renderer reads the same layered brand from `GET /v1/renders/github/brand?repo=owner/name` with `CLOUD_SYNC_SECRET`. The reply holds `brand` (name, theme, tokens), `voice` with the narrator's ElevenLabs `id`, and `cta`. `brand` is null unless the repository is connected with PR videos on.

## Database access

CleanTake Cloud connects directly to Postgres through its server-side `DATABASE_URL`. Keep this credential out of browsers and plugins. The `public` schema is private to the application: Supabase API roles, including `service_role`, must not have schema access. Row-Level Security is enabled without client policies as a second safeguard. The server uses the table owner and checks user and organization permissions in application code.

Create new tables with the migration role, enable Row-Level Security, and do not grant the API roles access. To check a hosted instance without reading customer data, run `SELECT has_schema_privilege('anon', 'public', 'USAGE'), has_schema_privilege('authenticated', 'public', 'USAGE');`. Both results should be false.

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
