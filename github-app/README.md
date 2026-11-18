# Cleantake GitHub App

This is separate from the Claude Code plugin. It runs on Cloudflare Workers, not GitHub Actions.
Installing the app subscribes it to repository events; target repositories need no workflow file.

A new private, same-repository PR in the Cleantake pilot queues a 30-second video, rendered in a Cloudflare Container.
The app updates its bot comment with a private, seven-day viewing link and an **Open in clean_video** link when the draft is ready.
The renderer reads patch evidence but never checks out or runs the PR's code. Draft PRs are eligible;
forks, updates, and reopened events do not start automatic videos. A human repository writer can post
`@cleantake` in a PR conversation to request its current head. No CI check or workflow is added.
See [manual requests](manual-triggers.md) for triggers, revisions, and failure recovery.

Repositories outside `VIDEO_REPOSITORIES` do not start production or post comments. [Operations](operations.md) covers the queue, private storage, Mac service, and recovery.

## Worker

- GitHub App: [Cleantake PR](https://github.com/apps/cleantake-pr), owned by `jcllobet`
- App ID: `5594172`
- Installation ID on `remotely-works`: `178162671`
- Cloudflare account: `Jan.carbonell@remotely.works's Account` (`a850c332c7edd3359c4f5ba836f67f50`)
- Worker: `cleantake-github-app`
- Health: <https://cleantake-github-app.jan-carbonell.workers.dev/health>
- Webhook: `https://cleantake-github-app.jan-carbonell.workers.dev/webhooks/github`
- Allowed repository: `remotely-works/cleantake`

## Installation and permissions

The app is registered under the personal account with public installation availability, which is
required to install a personally owned app on an organization. Installation access alone does not
activate production: the Worker and local operator allowlists keep the pilot limited to
**`remotely-works/cleantake`**, even when more repositories are selected in GitHub.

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

The app uses **Play**: [1024px PNG](../assets/app-icons/play.png) and
[SVG source](../assets/app-icons/play.svg).
Change the app avatar in its GitHub settings to update its identity beside PR comments.

## Bridge-backed PR analysis

`operator.json` binds this pilot to Jan Carbonell (`jcllobet`) and `remotely-works/cleantake`.
From `github-app/`, run `npm run analyze-pr -- remotely-works/cleantake <number>` for manual
analysis. This command requires server-side `CODEX_BRIDGE_URL` and `CODEX_BRIDGE_TOKEN`, and
uses `OPENROUTER_API_KEY` as the fallback when it is set. It sends bounded patches through
ai-api-sub-bridge, or OpenRouter when the bridge is unavailable; it never starts Codex or signs into ChatGPT.

The analysis command accepts private, same-repository PRs, at most 60 files and 24 KB of
eligible patch context. It excludes credential files, lock files, binaries, and unavailable
patches. Private receipts and the production lock stay under `~/.cache/cleantake/operator-runner/`.
The command does not generate narration, render videos, or publish results.

## Manual PR video

From `github-app/`, run `npm run render-pr -- remotely-works/cleantake <pr-number>`.
It produces one 30-second, light, 1080p draft with the default ElevenLabs River voice and no music.
The ChatGPT step receives bounded patches with tools disabled; trusted templates and Cleantake's
existing `init`, `seal`, `render`, and `thumbnail` commands create the actual film.
Each scene's shot follows its evidence: a removed or added patch line becomes a diff (the old line is struck
through, the new one appears), a single quoted line gets a highlight, and a scene without code is a large
statement whose words ink in with the narration. `candidates/a.motion.json` lets `check` assert that each
title and panel arrives in time and stays in frame.
The narration key is loaded from `ELEVENLABS_API_KEY` or that one value in the repository `.env`.
No other voice is substituted. Paid MP3s, the film plan, frozen batches, and packaged outputs are retained
under `<films folder>/<repo>/pr-<repository>-<number>-<head>/`; retries reuse completed work.
The command verifies duration, 1920×1080 dimensions, an audio stream, and artifact hashes.
It registers the same editable source directory in clean_video and attaches the completed MP4 to its
initial version. The printed receipt includes `editorUrl` and `editorProjectId`; cached runs reuse the
same project without overwriting subsequent human or Clippy edits. Registration works offline from the
editor server; run `npm run dev` at the repository root to open the local link on port 5292.
The automatic bridge carries that link through upload, job completion, the PR comment, and the watch
page. A localhost link opens on the viewer's machine, so only Mac-runner videos have it; hosted
container videos have no editor link.
`node scripts/test-editor-handoff.mjs` tests registration, retained renders, safe links, retries and
Worker publication with a simulated GitHub endpoint.
It does not publish by itself. The automatic runner calls the same producer for queued webhook jobs.

## Planning providers

Planning uses [AI API Sub Bridge](https://github.com/remotely-works/ai-api-sub-bridge), a separate
host service with an OpenAI-compatible API. Only that host runs Codex and signs into ChatGPT.
Repository installers and CleanTake's hosted app do not sign in with ChatGPT.

When the bridge is unavailable, planning falls back to OpenRouter with the same Chat Completions
request. `profile.mjs` sets the order and models: `gpt-6.1-sol` through the bridge, then
`anthropic/claude-haiku-5.5` through OpenRouter, both with medium reasoning. The bridge counts as
unavailable when `GET /v1/models` does not answer within seven seconds, or when a request is
unreachable, times out, or returns `408`, `409`, `429`, or `5xx`. Authentication and request errors
(other `4xx`) stop without a fallback. OpenRouter requests require zero data retention
(`provider: {zdr: true, data_collection: "deny"}`), because the fallback sends private PR patches
to OpenRouter and its model provider. The plan, the job record, and the finished PR comment name
the model that planned the video.

**AI Bridge owns:** installation, host configuration, login, Codex execution, generic
HTTP authentication/client, service lifecycle, and stable connection documentation.
**CleanTake owns:** GitHub installation and allowlists, PR evidence, film prompts and
schema validation, rendering, narration, storage, and bot publication.

CleanTake imports `@remotely-works/ai-bridge/client` from a full commit pinned in
`package.json` and the lockfile. `npm ci` requires GitHub access to that private repo.
There is no sibling-checkout dependency and no local path to the bridge's code.
Set up the host using the bridge repo's instructions; configure a stable HTTPS origin
using its [networking guide](https://github.com/remotely-works/ai-api-sub-bridge/blob/main/docs/networking.md).
A cloud app cannot reach the host through `127.0.0.1`.

Choose one server-side configuration:

- **Direct bridge:** set `CODEX_BRIDGE_URL` (the bridge origin or path prefix, without `/v1`),
  `CODEX_BRIDGE_TOKEN`, and optionally `OPENROUTER_API_KEY` on the renderer process.
  The existing PR planning step calls the providers without a local Codex installation or ChatGPT login.
- **Hosted app relay:** set those secrets on the Cloudflare Worker. Its private
  `POST /api/plan` route accepts bounded PR context for already allowed repositories,
  builds the app's film prompt/schema, calls the providers in order, and validates the result.
  Set `CLEANTAKE_PLANNER_URL` (app origin) and `CLEANTAKE_PLANNER_TOKEN` (the existing
  private `RUNNER_TOKEN`) on the renderer to use the relay in the PR workflow.

Use `npx wrangler secret put CODEX_BRIDGE_URL`, `npx wrangler secret put CODEX_BRIDGE_TOKEN`,
and `npx wrangler secret put OPENROUTER_API_KEY` to configure the relay, then deploy normally.
No ChatGPT token, bridge config file, or tunnel credential is uploaded to the app.
Keep bearer tokens in server secrets, never browser code. Failed requests never fall back
to local Codex. Missing settings are an error, even when this Mac has an existing ChatGPT login.

PR events still enter the durable queue. The renderer leases a job, collects bounded
patches, obtains the plan over HTTP, and performs its existing rendering/publishing.
This integration adds remote planning, not remote rendering. Private-repository and
installation allowlists are unchanged. Installing on another repo does not enable it.

`npm test` covers app authentication, allowlists, and film validation. `npm run check`
builds the Worker. To verify against a running bridge, provide `CODEX_BRIDGE_URL` and
`CODEX_BRIDGE_TOKEN`, then run `npm run prove-bridge`. This consumes real subscription
usage. With `OPENROUTER_API_KEY` and `PROVE_PROVIDER=openrouter`, the same proof points the
Worker at a closed bridge port and checks that OpenRouter plans instead, for about $0.001. The actual renderer entry point calls the actual Worker handler in a separate
local HTTP process; both callers have no Codex on PATH or OpenAI credentials supplied.
The PR patch is explicitly synthetic, so this is not proof of a deployed webhook or
rendered video. Private receipts go to `.cleantake/bridge-proof/` in the repo root.

## Local control page

On a Mac with the optional runner, open <http://127.0.0.1:8790>. Its user LaunchAgent keeps it running.
For foreground development, stop that service first and run `npm start` from `github-app/`.
The page shows the live ai-api-sub-bridge connection and production jobs. It contains no
ChatGPT sign-in or reconnect flow; authentication belongs only to the separate bridge host.

Missing configuration, connection failures, expired host login, and quota errors fail explicitly.
Queued jobs publish bridge failures before narration or rendering. The page binds to loopback,
checks its origin and session token, and still requires the GitHub operator in `operator.json`.
The authenticated Worker `GET /api/bridge/status` relays a read-only bridge connection check.
No inference is consumed by that check. Reload the page after a service restart.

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
```

The `secret put` commands prompt for their values; they do not belong in command arguments.
Alternatively, pipe the downloaded PEM directly to the private-key command through standard input.
Keep the original key in a secure secret store and out of Git history.

The deployment uses the Cloudflare account pinned in `wrangler.json`. Run `wrangler login` if access
expires. `npm run check` checks JavaScript syntax and builds the Worker without publishing it.
`npm run deploy` deploys the Worker directly; this repo does not configure automatic deployments.

Do not expand access without approval. Video production requires installation access, both
`ALLOWED_REPOSITORIES` and `VIDEO_REPOSITORIES` in `wrangler.json`, and the local `operator.json`
allowlist. [Operations](operations.md) documents private storage and `connect-runner.mjs` setup.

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
- Requests over 1 MiB are rejected. Only signed `pull_request.opened` events for allowed repositories
  can request a GitHub installation token.
- Each token is limited to the event's repository and `pull_requests: write`.
- Video webhooks acknowledge only after SQLite stores the job. The queued comment runs separately;
  publication checks the current PR head again and updates only this app's own marked comment.
- A repository/PR/head/profile identity prevents duplicate video jobs; leasing selects one Mac worker.
  Failed jobs require an explicit retry and retain paid narration and completed media.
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
The MP4 and thumbnail stay in the private R2 bucket and play through the watch page's token-checked routes;
they are never attached to the GitHub comment. GitHub attachment size limits therefore
do not apply. Each uploaded artifact is limited to 95 MiB.

After a successful run, the bot marks its earlier failed attempts on that PR as
superseded and links to the successful video. Original errors stay in collapsed
details for diagnosis. Each manual request still has its own reply; GitHub shows
that reply's creation time even when the bot later updates it with the result.
