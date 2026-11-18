# PR video operations

## Active pilot

Only `remotely-works/cleantake` is active. Jan Carbonell (`jcllobet`) operates the app.
Automatic jobs default to one 30-second, 1920×1080 light-theme draft, English, the default ElevenLabs River
voice, no music, and one thumbnail. Tagged requests can select 30 or 60 seconds, light or dark theme,
a title, and editorial focus; see `manual-triggers.md`. This is a separate app, not a plugin hook or GitHub Action.

The app needs Pull requests write, metadata read, and Issues read for comment webhooks.
Posting tokens still request only Pull requests write. The hosted renderer reads the private PR patches
with a per-job installation token limited to Pull requests read; the GitHub App does not need Contents
permission. The renderer never checks out the PR.
Patch context is bounded to 60 changed files and 60 KB for videos; this is not a complete secret scanner.
When all eligible patches do not fit, whole patch files are selected within that limit,
with source files first. Every omitted file is listed in the planning context so the film
can disclose its limits; patches are never truncated into misleading partial lines.
Only approved repositories may send their eligible patch text to Jan's ChatGPT account.

## Hosted renderer

PR videos render in a Cloudflare Container, not on a Mac. `wrangler.json` defines the `Renderer`
Durable Object, its container (`renderer.Dockerfile`, build context `..`, `standard-4`, one instance),
the private R2 bucket `cleantake-pr-videos` (binding `VIDEOS`), and a five-minute cron.
When the bot announces a queued job, the Worker starts the container. It leases jobs through the
same job API as a Mac runner, renders each with the plugin's Hyperframes pipeline, uploads the MP4
and thumbnail to the Worker, and exits once the queue stays empty. A failed start retries after 30
seconds while announced jobs wait; the cron also starts it for any announced queued job.

Worker secrets: `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `RUNNER_TOKEN`,
`CODEX_BRIDGE_URL`, `CODEX_BRIDGE_TOKEN`, `OPENROUTER_API_KEY`, and `ELEVENLABS_API_KEY`. We pay for
planning and narration; installing organizations supply no keys.

Deploy from `github-app/` with `npx wrangler deploy`. It builds the amd64 renderer image with Docker,
pushes it to Cloudflare's registry, and deploys the Worker. When the local disk has no room for
Docker, point the Docker CLI at another machine: `DOCKER_HOST=ssh://agentic-mac npx wrangler deploy`.
That host's non-interactive SSH `PATH` must contain `docker` (on the agentic MacBook,
`~/.local/bin/docker` links to Docker Desktop's CLI). Containers cannot start for a few minutes
after a deploy; the retry and the cron cover that window.

Check a render without the queue by running the image with `GH_TOKEN`, `CLEANTAKE_PLANNER_URL`,
`CLEANTAKE_PLANNER_TOKEN`, and `ELEVENLABS_API_KEY`:
`docker run --rm --env-file <file> -v <dir>:/work <image> github-app/scripts/render-pr.mjs owner/repo <pr>`.
Inspect Worker and wake logs with `npx wrangler tail`.

## Optional Mac runner

A Mac can also lease jobs. It is off on the agentic MacBook now that the container renders.
Prerequisites: the plugin's setup, Node 22+, Python 3.12+, FFmpeg, `gh` signed in as Jan, and Wrangler.
From `github-app/`:

```sh
npm ci
CLEANTAKE_WORKER_URL=https://cleantake-github-app.jan-carbonell.workers.dev \
CLEANTAKE_USE_HOSTED_PLANNER=1 node scripts/setup-runner.mjs
node scripts/connect-runner.mjs
```

Runner setup saves the Worker origin and a dedicated runner token in
`~/.cache/cleantake/operator-runner/connection.json`, mode `0600`. Connection setup uploads that
`RUNNER_TOKEN` to the Worker, deploys, verifies the job API, and installs the user LaunchAgent
`works.remotely.cleantake`, which serves <http://127.0.0.1:8790>. Reconnect only while production is idle.
Logs are `server.log` and `server.stderr.log` in the same cache. To stop until next login:

```sh
launchctl bootout "gui/$(id -u)/works.remotely.cleantake"
```

Planning is pinned to `gpt-6.1-sol` with `model_reasoning_effort="medium"`, not Codex's default.
When the bridge is unavailable or its ChatGPT usage is limited, the Worker plans with
`anthropic/claude-haiku-5.5` through OpenRouter instead (zero data retention, about $0.001 per plan).
Narration consumes ElevenLabs credit.

## Event to delivery

1. GitHub signs `pull_request.opened`. The Worker checks the raw-body HMAC and repository allowlist.
   Eligible private, same-repository PRs enter SQLite before GitHub receives a successful response.
2. A repository/PR/head/profile identity deduplicates delivery. The app adds a real 👀 reaction to
   the author's original PR description. Its own comment describes the work and shows the video
   and planning settings as fenced YAML, sourced from `profile.mjs`.
   The Worker then starts the renderer container.
3. The renderer leases one job at a time and verifies the expected head again. If every planning
   provider is unavailable, the job fails explicitly.
4. Tool-disabled Codex plans five evidence-backed scenes. Exact source quotes, trusted escaped HTML,
   River narration, and the existing Cleantake project commands produce and verify actual media.
   The model selects verbatim quotes from file-specific options. Authored prose passes its tone check
   before paid narration; rendered source code and file identifiers must match pinned patch literals,
   rather than being rewritten to satisfy prose punctuation rules.
5. The renderer uploads the packaged MP4 and thumbnail to the Worker, which stores them in private R2.
   R2 rejects a file whose SHA-256 differs from the declared hash. Object keys contain the repository,
   PR, source head, and file hash.
6. The Worker checks that both files exist, rechecks the PR head, and updates its own
   `cleantake-pr[bot]` comment in place, replacing the progress message and YAML with a watch link.
   It then replaces its own 👀 reaction on the original PR description with 👍; other people's reactions
   stay unchanged. Reactions use the pull request's GraphQL node, never a comment node.
   The page streams the video (with range requests) and its poster from R2. No status check or merge gate is created.

The watch link requires no GitHub login: **anyone holding it can view until expiry**. The random
viewing capability expires after seven days, and the video and thumbnail routes check the same token.
Expiry does not remove the private objects or revoke copies already downloaded. The bucket is never public.

## Manual work and recovery

Post `@cleantake` as normal text in an open PR conversation to generate its current head.
`@cleantake-pr` also works. Only human users with write, maintain, or admin access can trigger it;
bots, ordinary issues, edited comments, quoted mentions, and code examples do not start jobs.
The comment is a trigger, not a chat prompt: extra text cannot change the locked video configuration.

Each trigger comment creates one pinned job and one bot response, updated from working to a video
link or a failure explanation with a bounded, redacted error block. Delivery duplicates never rerun
the comment, even after new commits arrive. A new comment requests the latest head; unchanged heads
reuse retained media. Notifications retry without rerunning paid generation, and generation waits
for its working response. Closed and fork PR requests fail without making model or narration calls.

- **Generate draft** queues an existing PR through the same service; it does not publish as Jan's user.
  A still-valid completed job is returned instead of producing a duplicate. An expired job can be
  submitted explicitly to reuse local media and issue new links.
- Failed jobs do not retry paid work automatically. Fix the cause and post a new mention or submit
  the PR from the control page. Control-page retries stop after five failures for the same job;
  inspect the job and source revision before another production run.
- A production lease lasts 45 minutes and extends with progress. An expired running lease becomes
  failed rather than silently rerunning. The hosted renderer keeps no media between container starts;
  a Mac runner reuses its retained plans, raw paid MP3s, frozen batches, and packaged outputs.
- If the PR head changes, production or publication stops. Submit the current revision explicitly.
  Automatic `synchronize` and reopened-event revisions are not enabled.
- The job may have playable media while GitHub publication failed. The control page shows that error;
  a retry reuses the local verified output rather than hiding the failure or choosing another voice.
- For a rejected delivery, repair access or configuration, then use GitHub App settings → Advanced →
  Recent deliveries to redeliver. GitHub does not retry failures automatically.
- After a service restart, reload the local page to obtain its new control-session token.

## Verification

Run `npm run check` in `github-app/`; run `claude plugin validate . --strict` and `git diff --check`
from the repository root.
A real smoke check posts `@cleantake` on an open PR and follows the job with `npx wrangler tail`. A full event check opens a fresh PR,
then confirms the bot comment, source SHA, hosted poster, 30-second playback with audio, and download.
`/health` alone proves none of those outcomes. Do not use fabricated media to claim production passed.

The authenticated `/api/jobs` routes are internal to the renderers. A Mac runner's local page proxies status and
submission with Host, Origin, and per-process control-session checks. Only the capability-protected
`/watch/<job-id>` page and its `/video` and `/thumbnail` routes expose hosted videos; no model credentials or runner key reach them.

## Moving the hosted app between accounts

The Worker runs in Jan's personal `jan.carbonell@remotely.works` Cloudflare account,
with origin `https://cleantake-github-app.jan-carbonell.workers.dev`. The account ID
is pinned in `wrangler.json`; the GitHub App remains owned by `jcllobet`.

Before switching the GitHub App webhook, provision `GITHUB_APP_ID`,
`GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `RUNNER_TOKEN`,
`CODEX_BRIDGE_URL`, `CODEX_BRIDGE_TOKEN`, and `OPENROUTER_API_KEY` on the new Worker. Verify an authenticated
plan with real, allowed PR evidence, then connect the renderer and test publication.
Update the existing app's webhook URL and matching webhook secret only after the
new instance is ready. No installation transfer or broader repository access is needed.

A new account creates a separate Durable Object namespace. Queue records and watch
capabilities do not move with the code. Inspect and drain old jobs before cutover;
retain the old deployment for existing viewing links. R2 buckets belong to one account, so
existing videos stay with the old deployment.

## Editing a generated PR video

The completed job links to both the signed playback and its local clean_video project. Start the editor
with `npm run dev` from the repository root, then use **Open in clean_video** in the PR comment or local
control page. The link is `http://127.0.0.1:5292/projects/<id>` and only works on the machine holding that
project. The editor works on the generated source directory, retains the initial render in Versions,
and lets Clippy create subsequent edits. Re-running the same pinned PR preserves those edits.
Deploy the Worker and restart the local runner after updating this handoff code; existing published
comments stay unchanged until their job is explicitly republished.
