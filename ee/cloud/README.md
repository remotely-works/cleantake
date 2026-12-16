# cleantake

The hosted app is the Enterprise Edition (EE) multi-tenant control plane, Brand Vault, managed voice/planning proxy, 4K render worker, and Slack `#video-pr-updates` PR notifier. It is licensed under [`ee/LICENSE`](../LICENSE) (`LicenseRef-CleanTake-EE`).

## Quick Start (Local)

```bash
cd ee/cloud
cp .env.example .env
npm install
createdb cleantake_cloud
npm run db:migrate
npm run db:seed       # seeds remotely-works + 6 repos + Remotely, Hindsight, CleanTake and Select Mage brands (Select Mage PR videos off)
CLEANTAKE_STORAGE=local LOCAL_STORAGE_DIR="$PWD/.cloud-storage" npm run dev  # http://127.0.0.1:5300
```

Use a local `DATABASE_URL`. Next.js reads `.env` even in development. `CLEANTAKE_STORAGE=local` requires an explicit directory and bypasses S3. Run `npm test` only with a disposable `TEST_DATABASE_URL`: the suite replaces the public schema.

## Project versions

See the [handoff commands](../../README.md#hand-a-film-to-a-teammate). Each uploaded cut uses a completed `render_jobs` row. The first cut ID stays in `batch_id` and the review URL. `?cut=ID` selects an earlier version. Only creators and admins can fetch sources, save or restore. The server stores rebuild instructions as text; it never runs project code.

The client uploads parts of up to 3 MiB. Finalization checks hashes, writes private source and video objects and removes staged parts. The cut records part lengths and SHA-256 hashes in its audit data. Clients can request missing ZIP ranges and omit unchanged parts on save. The server reuses only parts of the authorized parent cut, never a caller-supplied storage key. Older cuts without part metadata use whole ZIP downloads. Allow deletion only for the staging prefix. Set an expiry for abandoned uploads under `orgs/ORG_ID/project-uploads/`, never `orgs/ORG_ID/projects/`. Keep these separate from public launch references. Verify storage policy, memory and request time limits before enabling large uploads in a deployment.

## Motion library

Open `/{org}/explore/motion` from **Explore → Motion components**. The private index is a snapshot, not an editable catalog. Nanoframes owns the selected components, usage and preview notes. CleanTake owns pack membership and direction in `plugin/skills/cleantake/motion-packs.json`. Update `plugin/nanoframes.lock` first, then run `npm run check:nanoframes -- ../nanoframes` at the repository root. From `ee/cloud` in the same checkout, generate the library with Google Chrome and FFmpeg (libx264) on PATH or in Chrome’s standard install location. The pinned Nanoframes install supplies Playwright.

```sh
CLEANTAKE_STORAGE=local LOCAL_STORAGE_DIR="$PWD/.cloud-storage" node scripts/import-motion.mjs --generate
```

Use the same storage directory when starting Next. Hover over the player to loop a preview, or use its controls. Native demos run the pinned Nanoframes components. Reference-only demos are original illustrations of the technique, not footage from Hyperframes. Add a scene in `scripts/motion/render.mjs` for a new native component or a drawing in `scripts/motion/illustrate.mjs` for a new reference. Missing scenes stop the import before upload. Search by name, ID, category or technique. Only creators and admins get a copy command.

For an approved hosted import, set the private bucket environment, unset `CLEANTAKE_STORAGE` and run `node scripts/import-motion.mjs --generate`. This does not read the gallery. To review original Hyperframes clips locally, replace `--generate` with the gallery media directory. For hosted originals, also pass `--approved /absolute/path/to/clearance.json` after the media directory. The clearance file must map **only** redistribution-cleared component IDs to the reviewed MP4 SHA-256 digests. The importer generates demos for all remaining entries. Do not assume the code license covers media in a demo. The importer checks all files before uploading, then replaces `references/motion/index.json` last. Only listed clips under `references/motion/` are available to signed-in workspace members. The public launch reference Worker does not serve them.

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

## Stripe billing ($10 per seat per month)

```bash
npm run stripe:setup
```

Export `STRIPE_SECRET_KEY` before setup. Set `STRIPE_PRICE_ID` to the printed price and configure `STRIPE_WEBHOOK_SECRET` for `/v1/billing/webhook`. Keep the printed promotion private. It covers 12 months of Cloud seats for up to 10 redemptions. Any permanent discount must be restricted to the workspace’s Stripe customer. New workspaces start inactive. Admins can choose seats and enter a promotion in Stripe Checkout from Settings. Every org's voice, planning, and render calls are recorded in `usage_events` and gated by `orgs.monthly_spend_cap_cents`.

## Repository videos

1. Link the workspace to its verified GitHub organization (`orgs.github_org`). Only a matching CleanTake Cloud GitHub App installation supplies repositories. Sign-in alone does not link a workspace.
2. In **Settings → Repositories**, choose **Install GitHub App** or **Add repositories**. Select the repositories in GitHub and save. If GitHub requires owner approval, wait for it. Cloud syncs on signed App installation events and after installation sign-in. **Sync from GitHub** rechecks the live selection. With all-repository access, sync after creating a repository if it is missing.
3. Enable Videos for a connected private repository. Public video production is limited to CleanTake and Nanoframes by name and GitHub ID. Forks are excluded. The same App handles sign-in, discovery, events and PR comments. Cloud verifies the signature, installation, subscription, spend cap and settings before signing a request to the [renderer](../../github-app/operations.md#repository-access). No second installation is needed.
4. New and reconnected repositories start with Videos and Slack off. Removing access disables delivery without deleting history. Migration `012_github_app_repositories.sql` disconnects old per-repository webhook entries. Select them in the App to reconnect. The one-time Select Mage migration preserves its existing video and Slack preferences while disconnected. They resume on the first App sync that includes it. Later removals turn both off as usual. Keep the Cloud App’s signed `/v1/webhooks/github` endpoint configured with `GITHUB_WEBHOOK_SECRET`.

In **Settings → Repositories**, admins can switch automatic videos and Slack posts on or off separately. Choose **Every PR open**, **Every PR merge**, **Daily** or **Weekly**. Save the row to change the frequency. This preserves the configured recap time. Existing enabled repositories keep PR open; new repositories default to PR merge. The default recap time is **00:01 UTC**. Weekly recaps run on Monday.

A recap covers all eligible same-repository PRs merged in the preceding 24 hours or seven days, including the start and excluding the scheduled minute. Empty periods produce no video. Recaps appear in the review feed and never post to a PR. Configure the same `CLOUD_SYNC_SECRET` on both services. `RENDERER_URL` is the Worker origin (defaults to the production Worker on Vercel production only). Cloud alone holds `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_WEBHOOK_SECRET` for the Cloud App. Apply `npm run db:migrate` and deploy Cloud before updating the Worker.

## Slack video updates

1. Name the Slack app and bot **cleantake** and upload [the app icon](app/icon.png). Give the bot `chat:write` and `files:write`, then invite it to the channel.
2. Set `SLACK_BOT_TOKEN` and `SLACK_DEFAULT_CHANNEL_ID` in `.env`. In **Repositories**, select the channel name to edit the name and ID together. The ID routes posts. Update the saved name after a Slack rename. Remove an override to use the organization channel, then the service channel.
3. Each video gets one Slack post with the MP4 attached for native playback and a **Watch & review** link. Anyone with the link can watch without signing in. The unlisted watch page requests no indexing. The feed and comments require a team login. Delivery retries reuse the post and any completed upload.

## Verification

```bash
npm test              # real Postgres test suite (auth, brand merge, repo sync, storyboards, billing, proxies, Slack)
npm run typecheck
npm run build
```
