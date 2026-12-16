# Cleantake GitHub App

This is separate from the Claude Code plugin. It runs on Cloudflare Workers, not GitHub Actions.
Installing the app subscribes it to repository events; target repositories need no workflow file.

In Cloud, choose a video on PR open, on merge, or a daily or Monday recap in **Settings → Repositories**. [Scheduled recaps](operations.md#scheduled-recaps) go to Cloud and optionally Slack, not to a PR.

An eligible, same-repository PR selected for an individual video gets a narrated update whose length follows the changes. The Worker starts one
Cloudflare Container for that job, which plans with Claude Opus, narrates with ElevenLabs, renders, and
uploads the video. The bot comment then becomes a private, seven-day viewing link.
On PR open or merge, Opus gets the [same PR filming brief as the local skill](../plugin/skills/cleantake/pr-film.md) and the pinned change. No chat history, example video or editorial sign-off is needed. The bot publishes the finished render automatically. For a UI change it can recreate the relevant states in HTML without a recording or a running preview. These scenes are labelled as reconstructions and displayed as images; the renderer never checks out or runs PR code. Draft PRs are eligible;
forks, updates, and reopened events do not start automatic videos. A human repository writer can post
`@cleantake` in a PR conversation to request its current head. No CI check or workflow is added.
See [manual requests](manual-triggers.md) for triggers, revisions, and failure recovery.

Repositories outside `VIDEO_REPOSITORIES` do not start production or post comments. [Operations](operations.md) covers the renderer, private storage, and recovery.

## Worker

- GitHub App: [Cleantake PR](https://github.com/apps/cleantake-pr), owned by `jcllobet`
- App ID: `5594172`
- Installation ID on `remotely-works`: `178162671`
- Cloudflare account: `Jan.carbonell@remotely.works's Account` (`a850c332c7edd3359c4f5ba836f67f50`)
- Worker: `cleantake-github-app`
- Health: <https://cleantake-github-app.jan-carbonell.workers.dev/health>
- Webhook: `https://cleantake-github-app.jan-carbonell.workers.dev/webhooks/github`
- Configured repositories: `remotely-works/cleantake` and `jcllobet/nanoframes`

## Installation and permissions

The app is registered under the personal account with public installation availability, which is
required to install a personally owned app on an organization. Installation access alone does not
activate production: the Worker's repository allowlists keep the pilot limited to
the two repositories above, even when more repositories are selected in GitHub. Public PRs must match the Nanoframes repository ID. Fork PRs remain excluded. See [operations](operations.md) for the separate GitHub App and Cloud workspace requirements.

The app needs **Pull requests: Read and write**, **Issues: Read** for comment webhooks, and automatic
metadata read access. It subscribes to **Pull request** and **Issue comment** events; it processes only
eligible PR comments and does not request user OAuth authorization. Posting tokens remain limited to
`pull_requests: write`.

The owner can manage its webhook URL, webhook secret, keys, and event subscriptions at
<https://github.com/settings/apps/cleantake-pr>. Keep webhook delivery active with SSL verification.
The current installation is at <https://github.com/apps/cleantake-pr/installations/178162671>.

To verify the pilot, open a new eligible PR. Confirm the queued bot comment becomes a working video
link authored by `cleantake-pr[bot]`, not `github-actions[bot]`. Existing PRs need manual submission.
Changing the owner to `remotely-works` later requires an app transfer by the owner and acceptance by
an authorized organization account; this rollout does not transfer it.

## App icon

The GitHub bot avatar uses **Play**, not the mark burned into films. CleanTake films use the [Cloud app icon](../ee/cloud/app/icon.png) in both themes: black slashes on lime, at the top left beside a compact title. The cover (also the poster), all scenes and the end card share this header. The bot avatar files are: [1024px PNG](../assets/app-icons/play.png) and
[SVG source](../assets/app-icons/play.svg).
Change the app avatar in its GitHub settings to update its identity beside PR comments.

## Manual PR video

From `github-app/`, run `npm run render-pr -- remotely-works/cleantake <pr-number>` to render one
draft locally with the same producer the container uses. It needs `gh` with access to the repository,
`BRIDGE_URL` with `BRIDGE_TOKEN` or `OPENROUTER_API_KEY`, and `ELEVENLABS_API_KEY` (or that one value in the repository `.env`). It produces
one light, 1080p draft with the default ElevenLabs River voice and no music, and publishes nothing.

The shared [PR brief](../plugin/skills/cleantake/pr-film.md) asks for one product task, not a tour of the diff. The title appears on the poster and stays up for the opening line of narration. Each shot cites a pinned patch off screen. The player labels reconstructions and examples outside the artwork. It accepts sandboxed HTML, CSS and inline SVG or supplied screenshots, never planner scripts. The producer checks declared code quotes against the patch, not arbitrary text drawn in the artwork.

The skill and renderer share the Nanoframes component kit pinned by [`plugin/nanoframes.lock`](../plugin/nanoframes.lock): eight native moves and a searchable catalog of 104 selections. This is separate from the launch video catalog. The player supplies the local frame number to each shot. It needs no catalog or external animation runtime at render time. The planner uses the skill's Product pack by default. Reference-only items can inform the design but cannot run as `data-nf` components. The cover uses per-word rise and consecutive before/after captures use the wipe. The player seeks the components, CSS animations, Nanoframes camera moves and subtitles on the narration clock. The same pinned `browser/frames.mjs` and `render` export `film.html` locally and in the container. Paid takes, the plan, film sources and receipt stay in the job folder. Retries reuse completed work. The producer verifies duration, dimensions, audio and artifact hashes before publication.

The renderer image installs the full dependency at build time. For local work, run `npm run install:nanoframes` at the CleanTake root. Run `npm run check:nanoframes -- ../nanoframes` to compare every installed upstream file with a checkout containing the pinned commit.

## Brand

When a job starts, the Worker asks CleanTake Cloud for the brand of the repository
(`GET $CLOUD_JOB_URL/brand?repo=owner/name` with `CLOUD_SYNC_SECRET`, `src/brand.mjs`) and passes it to the container with the job.
The film takes these from it:

- colors (`accent`, `ink`, `muted`, `ground`, `surface2`, `border`) and font families, written to `styles/brand.css`;
- `titleUnderline`, a band behind the key words of the cover title, which the planner picks;
- the narrator, from the brand's voice;
- `footerLine` as the sign-off and `cta.line` with `cta.target` on the end card. A target without a line is not shown;
- `positioning`, `audience`, the writing voice and the copy rules, given to the planner as guidance for wording. Repository text stays the only evidence.

Size, language, music and the planning model come from `profile.mjs`. An explicit request theme overrides the repository brand theme; an unbranded film defaults to light. Surface colors and the
underline apply only when the film's theme is the brand's theme. A brand font the image does not ship (it ships Roobert, Inter and
Geist Mono) falls back to the bundled face. The renderer does not download uploaded brand files. CleanTake films use the [bundled film pack](../plugin/skills/cleantake/assets/brands/cleantake/) for icon placement and theme defaults, even when Cloud is unavailable. Other repositories do not get the CleanTake icon. The fixed profile supplies the fallback voice.

## Planning

The renderer starts a separate Pi process in an empty directory with no inherited credentials or host settings. It invokes `/skill:cleantake` from the bundled `SKILL.md`. The only active tools are `render_cut` and `revise_cut`. The host reads patches as data and handles inference, narration and Nanoframes. Neither Pi nor the model can run shell commands, check out a PR or publish a video.

Each PR video is planned with `claude-opus-5-5` at medium reasoning (`profile.mjs`) on Jan's Claude
subscription, through [ai-api-sub-bridge](https://github.com/remotely-works/ai-api-sub-bridge) running on
the always-on Mac mini (`src/bridge.mjs`). The bridge runs the official Claude Code CLI without tools, one
request at a time. The planner submits the shared [numbered prompt](../plugin/skills/cleantake/pr-film.md)
and pinned patches together. For more than 96 KiB of patch text it requests evidence in ranges instead.
After narration and export, the same provider reviews two decoded frames per shot, including captions. It can replace scene artwork twice without recording new audio. A rejected or unreviewed film cannot be uploaded. Local projects retain the cuts in `edit/review-N/` and decisions in `metadata/reviews.json`. The client sends `provider: "claude"`, waits up to
three minutes while the bridge is busy, and accepts only a `claude-code-subscription` receipt for the
configured model. Private PR patches go to the mini and to Anthropic under that subscription's data settings.

The bridge has no public address. The container sends each request to the Worker at
`/api/jobs/<id>/bridge/ask` with its job's render secret; the Worker forwards it over the `BRIDGE` Workers VPC
binding (service `pr-updates` in `wrangler.json`) through the mini's private Cloudflare Tunnel `ai-bridge-mini` and adds
`BRIDGE_TOKEN`, which never enters the container. A local `render-pr` run instead reads `BRIDGE_URL` and
`BRIDGE_TOKEN` for a bridge it can reach itself, for example over `ssh -N -L 18788:127.0.0.1:8788 mini`.

OpenRouter (`src/openrouter.mjs`) is the fallback only. It plans with `anthropic/claude-opus-5.5` when
the bridge is not configured or planning fails due to availability or authentication, and only if `OPENROUTER_API_KEY` is set. Both routes accept screenshots. Review failures stop the job instead of switching providers.
Those requests use native tools and require zero data retention (`provider: {zdr: true, data_collection: "deny"}`).
Fallback planning and reviews use paid API requests; bridge requests draw on the subscription. The renderer receives the
planning settings from the Worker for its job only. The plan and the finished PR comment name the model,
and the receipt records the provider. With neither route configured, planning is an error; nothing
falls back to a local Codex or ChatGPT login.

For an authorized private comparison only, set `CLEANTAKE_REPLAY_MODEL=gpt-6.3-astra` on a local run with a configured bridge. This sends evidence and frames to the mini’s Pi Codex route, checks the exact model and subscription receipt, uses a separate project, and disables fallback. Hosted jobs do not use this option.

`npm test` covers webhook and render-callback authentication, allowlists, planning requests, container
start and retry, and film validation. `npm run check` checks syntax and builds the Worker and the renderer image.

## Setup and deployment

Use Node.js 22 or later. Run commands from `github-app/`:

```sh
npm ci
npx wrangler whoami
npm run check
npm run deploy
npx wrangler secret put GITHUB_APP_ID
npx wrangler secret put GITHUB_WEBHOOK_SECRET
npx wrangler secret put GITHUB_APP_PRIVATE_KEY
npx wrangler secret put BRIDGE_TOKEN
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
```

The `secret put` commands prompt for their values; they do not belong in command arguments.
Alternatively, pipe the downloaded PEM directly to the private-key command through standard input.
Keep the original key in a secure secret store and out of Git history.

The deployment uses the Cloudflare account pinned in `wrangler.json`. Run `wrangler login` if access
expires. `npm run check` checks JavaScript syntax and builds the Worker without publishing it.
[GitHub Actions](../.github/workflows/github-app.yml) tests PRs and builds the Worker and renderer image without deployment. A push to `main` repeats the checks and deploys the tested revision. Use the `github-app-production` environment for the Cloudflare deploy token. See [operations](operations.md#deployment) for setup and recovery. Local `npm run check` and `npm run deploy` need Docker.

Do not expand access without approval. Video production requires installation access, both
`ALLOWED_REPOSITORIES` and `VIDEO_REPOSITORIES` in `wrangler.json`. [Operations](operations.md) documents the renderer and private storage.

## Local use

Create an ignored `.dev.vars` file beside `wrangler.json` with `GITHUB_APP_ID`,
`GITHUB_WEBHOOK_SECRET`, and `GITHUB_APP_PRIVATE_KEY`. Use a quoted, multiline PEM value for the key.
Then run:

```sh
npm run dev
```

The local webhook path is `/webhooks/github`. GitHub needs a public HTTPS endpoint to deliver real
events; use the deployed Worker or an HTTPS development tunnel. Do not send real app keys or signed
payloads through a public webhook inspection service.

## Delivery and recovery

- The Worker checks the SHA-256 webhook signature against the raw request body before processing it.
- Requests over 1 MiB are rejected. Only allowed repositories can trigger videos from signed PR events, authorized mentions or scheduled recaps.
- Tokens are scoped to one repository. Reading changes needs `pull_requests: read`; posting to a PR needs `pull_requests: write`.
- Video webhooks acknowledge only after SQLite stores the job. The queued comment runs separately;
  publication checks the current PR head again and updates only this app's own marked comment.
- A repository/PR/head/profile identity prevents duplicate video jobs. Each job runs in its own
  container, named by the job ID, so a repeated start finds the same container.
  Failed jobs require an explicit retry, which renders again from the start.
- GitHub does not automatically redeliver failed webhooks. After fixing a configuration, timeout,
  or API failure, redeliver it from the app's **Advanced > Recent deliveries** page.
- `GET /health` reports that the Worker is reachable, not that GitHub credentials or installation
  permissions work. A webhook returns `503` while its required credentials are missing.

Inspect Worker failures with `npx wrangler tail`. Request bodies, private keys, webhook secrets,
and installation tokens are not logged by the app.

## References

- [GitHub's webhook app tutorial](https://docs.github.com/en/apps/creating-github-apps/writing-code-for-a-github-app/building-a-github-app-that-responds-to-webhook-events)
- [Webhook delivery guidance](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)
- [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

PR comments contain a link to the Cloudflare Worker’s `/watch/<job-id>` page.
The watch page serves the MP4 and thumbnail from private R2 for seven days. Each file is limited to 95 MiB.

After posting the link, the Worker also streams a copy of the MP4 to GitHub and publishes it in the
**CleanTake** PR artifact for the rendered commit. Reviewers can enable **Pull Request Artifacts** in
**Feature preview**. GitHub hosts this copy separately; the watch link's expiry does not remove it.
The Worker uses the [GitHub CLI extension's attachment grant flow](https://github.com/github/gh-pr-artifact)
with the App's existing installation permissions. If GitHub rejects the grant, upload, or artifact, the
Worker logs the failed step. It does not change the comment or fail the video job.

After a successful run, the bot marks its earlier failed attempts on that PR as
superseded and links to the successful video. Original errors stay in collapsed
details for diagnosis. Each manual request still has its own reply; GitHub shows
that reply's creation time even when the bot later updates it with the result.
