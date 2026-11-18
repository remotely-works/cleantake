# PR video operations

## Active pilot

Only `remotely-works/cleantake` is active. Jan Carbonell (`jcllobet`) operates this Mac.
Automatic jobs default to one 30-second, 1920×1080 light-theme draft, English, the default ElevenLabs River
voice, no music, and one thumbnail. Tagged requests can select 30 or 60 seconds, light or dark theme,
a title, and editorial focus; see `manual-triggers.md`. This is a separate app, not a plugin hook or GitHub Action.

The app needs Pull requests write, metadata read, and Issues read for comment webhooks.
Posting tokens still request only Pull requests write. Jan's local `gh` session reads the private PR
patches; the GitHub App does not need Contents permission. The renderer never checks out the PR.
Patch context is bounded to 60 changed files and 60 KB for videos; this is not a complete secret scanner.
When all eligible patches do not fit, whole patch files are selected within that limit,
with source files first. Every omitted file is listed in the planning context so the film
can disclose its limits; patches are never truncated into misleading partial lines.
Only approved repositories may send their eligible patch text to Jan's ChatGPT account.

## Setup on this Mac

Prerequisites: the plugin's setup, Node 22+, Python 3.12+, FFmpeg, Codex, `gh`, Supabase CLI, and Wrangler.
Jan must be signed into GitHub, and ai-api-sub-bridge must be configured and reachable. ChatGPT authentication lives only on the bridge host. From `github-app/`:

```sh
npm ci
CLEANTAKE_WORKER_URL=https://cleantake-github-app.jan-carbonell.workers.dev \
CLEANTAKE_USE_HOSTED_PLANNER=1 node scripts/setup-storage.mjs serjjaqhulmwznjbwdek
node scripts/connect-runner.mjs
```

Storage setup uses the Supabase CLI's saved login. It verifies or creates private bucket
`cleantake-pr-videos`; it changes no Supabase database tables. The service-role key has broad project
access and stays only in `~/.cache/cleantake/operator-runner/connection.json`, mode `0600`.
Do not put this file, the key, or signed viewing links into Git, logs, or public diagnostics.

The hosted planner option saves the app origin in the private runner configuration.
Connection setup puts the planner URL and dedicated runner token in the mode-0600
LaunchAgent so planning continues through AI Bridge after a restart. Configure the
Worker's `CODEX_BRIDGE_URL` and `CODEX_BRIDGE_TOKEN` before connecting the runner.

Connection setup uploads only the dedicated `RUNNER_TOKEN` to the Worker, deploys the Worker and its
SQLite Durable Object migration, verifies the private job API, and installs the user LaunchAgent
`works.remotely.cleantake`. Existing GitHub App secrets remain on Cloudflare. No ChatGPT token or
Supabase service key is uploaded to Cloudflare. Worker storage origin and bucket must match the local
configuration. Reconnect only while production is idle; another application on port 8790 is not stopped.
Keep this checkout on a branch that contains the runner until the stacked changes merge.

Open <http://127.0.0.1:8790> to check the live bridge connection. There is no local ChatGPT sign-in.
Finish OpenAI's flow in the browser; only Codex handles the resulting credentials and refreshes.
The page receives connection status, not OAuth tokens. Do not reconnect during production.
Planning is pinned to `gpt-6.1-sol` with `model_reasoning_effort="medium"`, not Codex's default.
When the bridge is unavailable or its ChatGPT usage is limited, the Worker plans with
`anthropic/claude-haiku-5.5` through OpenRouter instead (zero data retention, about $0.001 per plan).
Narration consumes ElevenLabs credit.

The LaunchAgent runs while Jan is logged into macOS. It restarts after a crash and at the next login;
it does not keep a sleeping Mac awake. Logs are `server.log` and `server.stderr.log` in the private
operator-runner cache. To stop until next login:

```sh
launchctl bootout "gui/$(id -u)/works.remotely.cleantake"
```

Remove the owned plist at `~/Library/LaunchAgents/works.remotely.cleantake.plist` to remove automatic
startup. This does not delete Codex credentials, paid narration, local films, or stored videos.
Do not run `npm start` on the same port while the managed service is running.

## Event to delivery

1. GitHub signs `pull_request.opened`. The Worker checks the raw-body HMAC and repository allowlist.
   Eligible private, same-repository PRs enter SQLite before GitHub receives a successful response.
2. A repository/PR/head/profile identity deduplicates delivery. The app adds a real 👀 reaction to
   the author's original PR description. Its own comment describes the work and shows the video
   and planning settings as fenced YAML, sourced from `profile.mjs`.
   Jobs remain queued while the Mac is offline. A leased job fails explicitly if the bridge is unavailable or its host login is disconnected.
3. The Mac checks every ten seconds and leases one job. Its local lock also prevents simultaneous
   analysis or production commands. It verifies Jan's GitHub identity and the expected head again.
4. Tool-disabled Codex plans five evidence-backed scenes. Exact source quotes, trusted escaped HTML,
   River narration, and the existing Cleantake project commands produce and verify actual media.
   The model selects verbatim quotes from file-specific options. Authored prose passes its tone check
   before paid narration; rendered source code and file identifiers must match pinned patch literals,
   rather than being rewritten to satisfy prose punctuation rules.
5. The Mac uploads the packaged MP4 and thumbnail to private Supabase Storage and signs both for
   604,800 seconds. Object paths contain the source head and file hash; raw originals stay local.
6. The Worker validates the receipt and storage paths, rechecks the PR head, and updates its own
   `cleantake-pr[bot]` comment in place, replacing the progress message and YAML with a watch link.
   It then replaces its own 👀 reaction on the original PR description with 👍; other people's reactions
   stay unchanged. Reactions use the pull request's GraphQL node, never a comment node.
   The page streams the signed video and matching poster. No status check or merge gate is created.

The watch link requires no GitHub login: **anyone holding it can view until expiry**. The random
viewing capability and both storage links expire; unsigned storage requests fail. Expiry does not
remove the private objects or revoke copies already downloaded. No public bucket or R2 is used.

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
  failed rather than silently rerunning. Check the Mac's process and `active.lock/pid` before retrying;
  never remove a live lock. Reuse retained plans, raw paid MP3s, frozen batches, and packaged outputs.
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
A real smoke check uses **Generate draft** for an existing PR. A full event check opens a fresh PR,
then confirms the bot comment, source SHA, hosted poster, 30-second playback with audio, and download.
`/health` alone proves none of those outcomes. Do not use fabricated media to claim production passed.

The authenticated `/api/jobs` routes are internal to the Mac runner. The local page proxies status and
submission with Host, Origin, and per-process control-session checks. Only the capability-protected
`/watch/<job-id>` page exposes hosted videos; no model credentials, admin storage key, or runner key reach it.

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
retain the old deployment for existing viewing links. Keep the same private Supabase
bucket rather than moving video files solely for a Worker-account change.

## Editing a generated PR video

The completed job links to both the signed playback and its local clean_video project. Start the editor
with `npm run dev` from the repository root, then use **Open in clean_video** in the PR comment or local
control page. The link is `http://127.0.0.1:5292/projects/<id>` and only works on the machine holding that
project. The editor works on the generated source directory, retains the initial render in Versions,
and lets Clippy create subsequent edits. Re-running the same pinned PR preserves those edits.
Deploy the Worker and restart the local runner after updating this handoff code; existing published
comments stay unchanged until their job is explicitly republished.
