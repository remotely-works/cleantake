# Working on CleanTake

The plugin ships one video skill, brand assets, example films, the Nanoframes exporter with its frame capture, contact sheet and kits, and a Python standard-library client for managed narration. Update the [skill](plugin/skills/cleantake/SKILL.md) when changing what the video agent sees. Hosted services and the website run separately.

`plugin/manifest.json` is the canonical package version. Bump the 0.x minor for a major change or the patch for a minor one. Run `npm run build:plugins`, `npm run check:plugins`, `claude plugin validate . --strict` and `claude plugin validate plugin --strict`. Keep the Claude, Codex and Pi exports self-contained and free of node_modules. Verify with `npm run test:standalone` and `npm run test:cloud`.

`plugin/nanoframes.lock` pins the full Nanoframes Git dependency. Run `node plugin/nanoframes.mjs` to install it and print its directory. Standalone builds include its source archive, not `node_modules`. Preserve upstream licences. Brand packs contain licensed marks and fonts. Remotely uses Roobert SemiBold 600 for display and Inter Regular 400 for body. Creative direction belongs to the brief.

Never commit credentials. Keep film assets outside the subject repository. Pass explicit paths to Nanoframes for local films and Cloud checkouts. For isolated Cloud client checks, point `CLEANTAKE_CACHE_DIR` at an absolute temporary directory. The retired editor and project CLI are available at the revision linked from the README.

## Website

`website/` is the `@cleantake/website` npm workspace and deploys as Cloudflare Worker `cleantake-website`.
The public URLs are `https://cleantake.dev` and `https://cleantake-website.jan-carbonell.workers.dev`.
From the repository root, use `npm run dev:website` (5173), `npm run check:website`,
`npm run build:website`, and `npm run deploy:website`. After a build,
`npm --workspace @cleantake/website run preview` runs the actual Cloudflare worker locally on 4173.
SvelteKit 3 config lives in `website/vite.config.ts`; TypeScript extends `$app/tsconfig`, and `#lib/*`
uses package imports. Keep the skill independent of this workspace.
The website follows [`docs/design-system.md`](docs/design-system.md), the Remotely Products Design System;
CleanTake is its reference example (theme, mark, lockup, landing). Read it before a website, brand, or logo change,
and follow it over older notes. The site self-hosts Roobert (titles), Inter (body and buttons), and IBM Plex Mono
(overlines); `#E4F222` appears only as the title underline, and buttons stay ink or light pills.
Keep colours inside authentic editor screenshots unchanged. How the site applies the system is in `website/README.md`.
The design system file is a read-only copy of the [source artifact](https://claude.ai/artifact/6FjXL1o5pMGBd7Rp63Zvwq?sk=Wki1H0pa9uQOEcLxhUMMpg#readme) (needs a claude.ai sign-in), taken 2026-11-26. Change the artifact, then copy it again; do not edit the copy.
`website/src/lib/installation.ts` owns the Claude Code, Codex, and Pi setup prompts. Copying a prompt never installs software. Keep private repository access explicit. Use the existing Worker route and DNS. See `website/README.md` for operations.

## Motion references

Nanoframes owns the component catalog (`kits/components.json`) and the native frame-driven components (`kits/components.js`). These are separate from the launch video catalog (`examples/launches.json`). Update them upstream, then change `plugin/nanoframes.lock`. CleanTake owns the editorial packs in `plugin/skills/cleantake/motion-packs.json`. Run `node plugin/skills/cleantake/motion.mjs --pack product --native` to inspect the PR defaults. Cloud imports a read-only snapshot for Explore. See [local setup and preview clearance](ee/cloud/README.md#motion-library). Never publish the local gallery cache as a whole.

## Launch references

`ee/cloud/references/` serves [the catalog](https://videos.cleantake.dev/catalog.json), [the observation library](https://videos.cleantake.dev/observations.json) and only the listed `/{path}/video.mp4` files from `references/launches/` in private R2. The rest of `cleantake-cloud` stays private. The Worker pins both JSON files with `CATALOG_SHA256` and `OBSERVATIONS_SHA256` in its Wrangler config. Check each observation against the catalog slug and film hash. Review entries and redistribution rights before updating the digests. From the repository root, run `node_modules/.bin/wrangler deploy --dry-run -c ee/cloud/references/wrangler.json`. Omit `--dry-run` only for an approved deploy. Verify `curl -fsS -r 0-15 -D - -o /dev/null https://videos.cleantake.dev/product-demo/linear/31e1ee33/video.mp4` returns 206 and a non-catalog path returns 404.

## GitHub App

`github-app/` contains the Cloudflare Worker for PR opens, merges, manual requests and scheduled recaps. Only the CleanTake Cloud GitHub App connects repositories. See [repository setup](ee/cloud/README.md#repository-videos) for sync and separate renderer approval. Configure frequency and Slack channel name and ID in Cloud at `/{org}/settings/repositories`. Recaps use the saved UTC time (00:01 unless configured through the API). Apply Cloud migrations and deploy the Cloud API before the Worker. Setup, deployment,
registration, and recovery are in [`github-app/README.md`](github-app/README.md).
From `github-app/`, use `npm ci`, `npm run dev`, `npm run check`, and `npm run deploy`.
`npm run check` checks syntax and builds without deployment. Only Cloud holds the CleanTake Cloud App key and verifies GitHub webhooks. The Worker accepts signed Cloud events at `/internal/github` and requests single-repository tokens from Cloud. Keep keys and local `.dev.vars` files ignored.
Cloud authorizes connected repositories with Videos enabled and an active or trial subscription within its spend cap. Exclude forks. Only `remotely-works/cleantake` (1414691561) and `jcllobet/nanoframes` (1479964837) are eligible public repositories. Never widen public access or installation scope without approval. The Worker records and publishes jobs; each job runs in its own Cloudflare Container
(`Renderer`, `github-app/renderer.Dockerfile`), and the Worker stores videos in private R2.
`.github/workflows/github-app.yml` checks PRs and deploys the Worker and its renderer on passing pushes to `main`. See [deployment setup](github-app/operations.md#deployment). GitHub Actions never runs the video jobs. We pay for narration and fallback planning through Worker secrets.
`npm run check` and `npm run deploy` build the renderer image with Docker; with no local disk room,
prefix them with `DOCKER_HOST=ssh://agentic-mac`. Hosted setup is in [`github-app/operations.md`](github-app/operations.md).
A PR video takes the repository's Cloud brand (`github-app/src/brand.mjs`) and falls back to `github-app/profile.mjs` when Cloud has none or cannot be reached.
Production rendering and narration never run on a Mac. The renderer runs `/skill:cleantake` in an isolated Pi child with only render and revision tools. It requires visual approval of the decoded export. See `github-app/README.md` for private comparison runs. Planning uses `claude-opus-5-5` on Jan's Claude subscription through
[ai-api-sub-bridge](https://github.com/remotely-works/ai-api-sub-bridge) on the always-on Mac mini (`github-app/src/bridge.mjs`,
`provider: "claude"`). The Worker forwards each job's planning requests over the `BRIDGE` Workers VPC binding and the mini's
private Cloudflare Tunnel; the bridge has no public address and its token stays in the Worker. OpenRouter (`github-app/src/openrouter.mjs`, zero data retention) plans only when the bridge is not
configured or fails. This app must never launch Codex or expose ChatGPT sign-in.
Hosted PR films and local video creation use the same installed shell exporter and browser frame producer. Verify the complete dependency with `npm run check:nanoframes -- /path/to/nanoframes`. Only the separate `ee/cloud/worker` service for saved `film.mjs` bundles needs the old project CLI; its own package lock pins it.

## Videos made in this repository

For an update addressed to existing CleanTake users, show both commands and ask the viewer to restart Claude Code.

```sh
claude plugin marketplace update cleantake
claude plugin update cleantake@cleantake
```

For first-time users, use the install commands in the README.
