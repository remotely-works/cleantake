# PR video operations

## Repository access

Install **CleanTake Cloud** once for sign-in, repository selection, events and publication. In the workspace mapped to the GitHub owner, sync the selection and enable Videos. Cloud checks the installation, subscription and monthly spend cap before issuing a short-lived token for one repository. Private repositories are eligible. Public repositories must match both name and ID: `remotely-works/cleantake` (1414691561) or `jcllobet/nanoframes` (1479964837). Forks and cross-repository PRs are excluded.

Automatic jobs default to one 1920×1080 light-theme draft, English, the default ElevenLabs River
voice, no music, and one thumbnail. A repository with a brand in CleanTake Cloud gets that brand's colors, fonts,
narrator, sign-off and call to action instead; see `README.md`. The planner chooses the runtime. Tagged requests can supply a duration target, light or dark theme,
a title, and editorial focus; see `manual-triggers.md`. This is a separate app, not a plugin hook or GitHub Action.

The app needs Pull requests write, metadata read, and Issues read for comment webhooks.
Posting tokens still request only Pull requests write. The hosted renderer reads the private PR patches
with a per-job installation token limited to Pull requests read; the GitHub App does not need Contents
permission. The renderer never checks out the PR.
The planner gets the numbered filming brief and all eligible patches in one request. If the combined patch text exceeds 96 KiB it gets the file index instead and requests the ranges it needs. The isolated Pi session runs the packaged CleanTake skill. After narration, it reviews two frames per shot decoded from the MP4. It can revise artwork twice. Delivery requires visual approval. Check `metadata/reviews.json` and `edit/review-N/` on local replays. GitHub’s PR files API exposes up to 3,000 paths and sometimes omits patches. The index reports unavailable evidence. Known credential files and their renamed counterparts are withheld.
Only approved repositories send their eligible patch text to the planner: the Claude subscription bridge on the Mac mini, or OpenRouter with zero data retention when the bridge is unavailable.

## Hosted renderer

Every PR video job runs in its own Cloudflare Container. `wrangler.json` defines the `Renderer`
Durable Object and its container (`renderer.Dockerfile`, build context `..`, `standard-4`, at most
five at once), the private R2 bucket `cleantake-pr-videos` (binding `VIDEOS`), and container logs.

When the bot has posted its working comment, the Worker gives the job a random render secret (it
stores only the hash) and asks the `Renderer` named by the job ID to start a container. The `Renderer`
mints an installation token limited to that repository's Pull requests read and starts
`github-app/scripts/render-job.mjs` with the job, that token, the render secret, the planning settings
(its bridge proxy address on the Worker, and `OPENROUTER_API_KEY`), and `ELEVENLABS_API_KEY`. The script reads the PR, plans, narrates, renders, uploads both files to
the Worker, and reports `complete` or `failed`; only a request with that job's render secret is accepted.
The container then exits. A failed start, for example in the few minutes after a deploy while
Cloudflare rolls out containers, retries every 30 seconds up to ten times. A job that has not reported
after 45 minutes fails with an explicit message, and its container is stopped.

Cloud holds `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_WEBHOOK_SECRET`. Worker secrets: `CLOUD_SYNC_SECRET` (shared with Cloud),
`BRIDGE_TOKEN`, `OPENROUTER_API_KEY`, and `ELEVENLABS_API_KEY`. `BRIDGE_TOKEN` is the bearer token of
ai-api-sub-bridge on the Mac mini (`ssh mini`, user `jans-agent`, LaunchAgent `works.remotely.ai-bridge`).
The Worker reaches it through the `BRIDGE` Workers VPC binding: service `pr-updates`, HTTP `127.0.0.1:8788`,
on the mini's shared private tunnel `ai-bridge-mini` (LaunchAgent `works.remotely.ad-studio-tunnel`), which also
carries the Ad Studio's `ad-studio` service. The host
config sets `claudeModel` to `claude-opus-5-5`, and the host needs `claude auth login` with the subscription.
Check the host with `ai-bridge doctor claude`; `connected: false` sends every plan to OpenRouter. Planning draws on that Claude
subscription; an OpenRouter fallback plan costs about $0.10. We pay for
narration; installing organizations supply no keys. A job takes about two minutes from the
`@cleantake` comment to the published link; nearly all of it is planning, narration, and rendering.

## Deployment

[CleanTake GitHub App](../.github/workflows/github-app.yml) runs `npm test` and `npm run check` on pull requests to `main` and on each push to `main`. Only a passing `main` revision can deploy. The deploy job checks the branch head again after it acquires the deployment lock. A manual run on `main` repeats the checks and can recover a failed deployment. To revert a bad release, revert the change on `main` and let the workflow rebuild both the Worker and its image.

In GitHub Settings → Environments, restrict `github-app-production` to the `main` branch and set `CLOUDFLARE_API_TOKEN` there. Use a dedicated deploy token for the account in `wrangler.json`, with permission to deploy the Worker and manage the renderer image and container. Never copy a developer's Wrangler login or any runtime secrets to GitHub. The workflow checks `/health` after deploying. This verifies Worker availability, not video generation. Use the smoke check below for a new job. Existing PR films are not regenerated by a deployment.

For a manual deploy from `github-app/` use `npx wrangler deploy`. It builds the amd64 renderer image with Docker,
pushes it to Cloudflare's registry, and deploys the Worker. When the local disk has no room for
Docker, point the Docker CLI at another machine: `DOCKER_HOST=ssh://agentic-mac npx wrangler deploy`.
That host's non-interactive SSH `PATH` must contain `docker` (on the agentic MacBook,
`~/.local/bin/docker` links to Docker Desktop's CLI).

To debug a render outside Cloudflare, build the image and run the producer in it:
`docker run --rm --env-file <file> --entrypoint node <image> github-app/scripts/render-pr.mjs owner/repo <pr>`,
with `GH_TOKEN`, `BRIDGE_URL` and `BRIDGE_TOKEN` or `OPENROUTER_API_KEY`, and `ELEVENLABS_API_KEY` in the env file.
`npx wrangler tail` shows Worker logs, including each container start and exit; container output
is in the Cloudflare dashboard's container logs.

## Scheduled recaps

Apply Cloud migrations through `012_github_app_repositories.sql` and deploy Cloud before the Worker. Each minute the Worker asks `GET /v1/renders/github?due=HH%3AMM` for enabled recap schedules using `CLOUD_SYNC_SECRET`. Check one repository with `?repo=owner/name`. Manual mentions ignore frequency but still require Videos. The Worker requests read or write access from `POST /v1/renders/github/token`; Cloud verifies the returned GitHub grant. No schedule or token falls back to the old App.

Cloudflare Cron runs every minute. At the configured time (default 00:01 UTC, Mondays for weekly), the Worker reads closed PRs in descending update order and filters same-repository merges by `merged_at` in `[scheduled time − period, scheduled time)`. It skips empty periods. Repository ID, frequency and scheduled time identify one job across repeated ticks. The container reads each merged PR and gives the planner its title, description and bounded patch excerpts. Each PR needs a scene citation. Cloud records the period and PR numbers, with no individual PR link. Recaps use the Cloud feed and optional Slack delivery only.

## Event to delivery

1. GitHub signs `pull_request.opened` or `pull_request.closed` with `merged: true`. Cloud checks the raw-body HMAC, access and frequency, then signs the event and payload together. The Worker checks this second HMAC at `/internal/github`.
   Eligible same-repository PRs enter SQLite before GitHub receives a successful response.
2. A repository/PR/head/profile identity deduplicates delivery. The app adds a real 👀 reaction to
   the author's original PR description. Its own comment describes the work and shows the video
   and planning settings as fenced YAML, sourced from `profile.mjs`.
   The Worker then starts that job's container.
3. The container verifies the expected head again. If the bridge fails, OpenRouter plans instead; if both fail, the job fails explicitly.
4. The planner chooses the scope and number of scenes from the PR description and inspected patches. Each shot is timed to its recorded narration. Exact source quotes, trusted escaped HTML,
   River narration, and the existing Cleantake project commands produce and verify actual media.
   Displayed excerpts must occur verbatim in an inspected patch. Diff rows must match complete changed lines. Authored prose passes its tone check
   before paid narration; rendered source code and file identifiers must match pinned patch literals,
   rather than being rewritten to satisfy prose punctuation rules.
5. The container uploads the packaged MP4 and thumbnail to the Worker, which stores them in private R2.
   R2 rejects a file whose SHA-256 differs from the declared hash. Object keys contain the repository,
   PR, source head, and file hash.
6. The Worker checks that both files exist, rechecks the PR head, and updates its own
   `cleantake-cloud[bot]` comment in place, replacing the progress message and YAML with a watch link.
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
the comment, even after new commits arrive. A new comment requests the latest head and renders it
from the start. Generation waits for its working response. Closed and fork PR requests fail without
making model or narration calls.

- Failed jobs do not retry paid work automatically. Fix the cause and post a new mention.
  Retries stop after five failures for the same job; inspect the failure before another run.
- A job that has not reported after 45 minutes fails, and its container is stopped.
- If the PR head changes, production or publication stops. Submit the current revision explicitly.
  Automatic `synchronize` and reopened-event revisions are not enabled.
- The job may have stored media while GitHub publication failed. The failure is recorded on the job;
  post a new mention to render and publish again. No other voice is ever substituted.
- For a rejected delivery, repair access or configuration, then use GitHub App settings → Advanced →
  Recent deliveries to redeliver. GitHub does not retry failures automatically.

## Verification

Run `npm run check` in `github-app/`; run `claude plugin validate . --strict` and `git diff --check`
from the repository root.
A real smoke check posts `@cleantake` on an open PR and follows the job with `npx wrangler tail`. A full event check opens a fresh PR,
then confirms the bot comment, source SHA, hosted poster, measured playback length with audio, and download.
`/health` alone proves none of those outcomes. Do not use fabricated media to claim production passed.

The `/api/jobs/<id>/…` routes accept only the container that holds that job's render secret.
Only the capability-protected `/watch/<job-id>` page and its `/video` and `/thumbnail` routes expose
hosted videos; no model credentials or render secrets reach them.

## Moving the hosted app between accounts

The Worker runs in Jan's personal `jan.carbonell@remotely.works` Cloudflare account,
with origin `https://cleantake-github-app.jan-carbonell.workers.dev`. The account ID
is pinned in `wrangler.json`; the GitHub App remains owned by `jcllobet`.

Keep the GitHub webhook on Cloud. Provision the Worker secrets above, set `CLOUD_APP_ID` to the Cloud App ID, and change `RENDERER_URL` in Cloud to the new Worker origin. Verify a real `@cleantake` request. No installation transfer is needed.

For the single-App cutover, retain the previous PR App installation for rollback only. Its direct `/webhooks/github` deliveries return 404. To roll back, restore the previous Worker version and matching Cloud deployment. Inspect Cloud App deliveries during the transition and redeliver missed events only after checking job history.

A new account creates a separate Durable Object namespace. Job records and watch
capabilities do not move with the code. Let running jobs finish before cutover;
retain the old deployment for existing viewing links. R2 buckets belong to one account, so
existing videos stay with the old deployment.

The renderer owns PR job status. Its Durable Object delivers the latest revision to Cloud at
`CLOUD_JOB_URL`, authenticated by the same `CLOUD_SYNC_SECRET` on both deployments. Undelivered
updates survive restarts and retry on an alarm. New jobs put their immutable MP4 and poster in the
private `cleantake-cloud` bucket. Earlier watch links continue using `cleantake-pr-videos`.
Cloud displays jobs for connected, video-enabled repositories owned by the matching organization.
A PR push alone creates no dashboard job.
