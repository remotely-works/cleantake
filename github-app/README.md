# Cleantake GitHub App

This is separate from the Claude Code plugin. It runs on Cloudflare Workers, not GitHub Actions.
Installing the app subscribes it to repository events; target repositories need no workflow file.

When a pull request opens, the app posts:

```text
hello world from cleantake
```

It does not read or run pull request code, generate a video, or add a CI check.
Draft and fork pull requests receive the same greeting. Updates and reopened pull requests do not.

## Worker

- GitHub App: [Cleantake PR](https://github.com/apps/cleantake-pr), owned by `jcllobet`
- App ID: `5594172`
- Installation ID on `remotely-works`: `178162671`
- Worker: `cleantake-github-app`
- Health: <https://cleantake-github-app.missedcall-agent-jcarbs.workers.dev/health>
- Webhook: `https://cleantake-github-app.missedcall-agent-jcarbs.workers.dev/webhooks/github`
- Allowed repository: `remotely-works/cleantake`

## Installation and permissions

The app is registered under the personal account with public installation availability, which is
required to install a personally owned app on an organization. The current installation selects
**only `remotely-works/cleantake`**. The Worker's allowlist independently enforces the same restriction.
No other repository is enabled by publishing the app's install page.

The app has **Pull requests: Read and write**, automatic metadata read access, and no other optional
permissions. It subscribes only to **Pull request** events and does not request user OAuth authorization.

The owner can manage its webhook URL, webhook secret, keys, and event subscriptions at
<https://github.com/settings/apps/cleantake-pr>. Keep webhook delivery active with SSL verification.
The current installation is at <https://github.com/apps/cleantake-pr/installations/178162671>.

To verify a new installation, open a new PR in an enabled repository. Confirm the greeting's author
is `cleantake-pr[bot]`, not `github-actions[bot]`. Existing PRs do not trigger the greeting.
Changing the owner to `remotely-works` later requires an app transfer by the owner and acceptance by
an authorized organization account; this rollout does not transfer it.

## App icon

The app uses **Play**: [1024px PNG](../assets/app-icons/play.png) and
[SVG source](../assets/app-icons/play.svg).
Change the app avatar in its GitHub settings to update its identity beside PR comments.

## Jan's local ChatGPT runner

`operator.json` binds this pilot to Jan Carbonell (`jcllobet`) and `remotely-works/cleantake`.
From `github-app/`, run `npm run analyze-pr -- remotely-works/cleantake 4` for a **manual PR analysis**.
This consumes ChatGPT/Codex usage through the Mac's existing `codex login`, not an OpenAI API key.
Confirm that login is your intended ChatGPT account; the GitHub operator check does not prove that
both providers represent the same person. The runner checks `gh api user` against Jan's configured ID.

The pilot accepts only private, same-repository PRs, at most 60 files and 24 KB of eligible patch context.
It omits known credential filenames, lock files, binaries, and unavailable patches. Codex receives only
that context, with command execution, plugins, hooks, child agents, and web search disabled. User config
and project instructions are excluded. API-key environment variables are not passed to Codex.

One local lock serializes runner jobs. Private analysis receipts go under
`~/.cache/cleantake/operator-runner/`; Codex manages its own authentication and refreshes.
After an interrupted run, inspect `active.lock/pid` there and confirm the process has stopped before
removing a stale lock. Auth failures require `codex login`; usage limits stop the job without API fallback.

The analysis command does **not** watch webhooks, generate videos, call ElevenLabs, or publish results.
It changes no live Worker behavior.
See [Codex's private CI authentication guide](https://learn.chatgpt.com/codex/auth/ci-cd-auth).

## Manual PR video

From `github-app/`, run `npm run render-pr -- remotely-works/cleantake <pr-number>`.
It produces one 60-second, light, 1080p draft with Jan's private ElevenLabs voice and no music.
The ChatGPT step receives bounded patches with tools disabled; trusted templates and Cleantake's
existing `init`, `seal`, `render`, and `thumbnail` commands create the actual film.
The narration key is loaded from `ELEVENLABS_API_KEY` or that one value in the repository `.env`.
No other voice is substituted. Paid MP3s, the film plan, frozen batches, and packaged outputs are retained
under `.cleantake/pr-<repository>-<number>-<head>/`; retries reuse completed work.
The command verifies duration, 1920×1080 dimensions, an audio stream, and artifact hashes.
It does not publish by itself. Opening a PR is not connected to this command yet.

## Local sign-in page

Run `npm start` from `github-app/` and open <http://127.0.0.1:8790> on this Mac.
The ChatGPT button starts the official `codex login` flow. Finish authentication on OpenAI's page;
Codex stores and refreshes its own credentials. The control page never receives ChatGPT tokens.
An existing connection appears as **Connected through Codex on this Mac**.
The page binds only to loopback and checks its origin and per-process session token before accepting
control requests. The GitHub operator must still match `operator.json`.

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

Change `ALLOWED_REPOSITORIES` in `wrangler.json` to enable more repositories, using comma-separated
`owner/repository` names, then redeploy. Also grant the installation access to those repositories.
An empty allowlist enables no repositories.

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
- The greeting stays on the request path with an eight-second GitHub API time budget. A GitHub or
  signing failure returns `502`; successful delivery is not acknowledged before the comment operation.
- Before posting, the Worker checks existing comments for its own app ID and greeting marker.
  Sequential redelivery does not add another greeting. Concurrent deliveries can still race;
  this prototype does not promise exactly-once delivery.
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
