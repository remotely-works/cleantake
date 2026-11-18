# Manual PR video requests

Post this as normal text in the PR's **Conversation** tab:

```text
@cleantake
```

`@cleantake-pr` also works. The requester must be a human account with write, maintain, or admin
access to the enabled repository. The pilot supports only open, private, same-repository PRs in
`remotely-works/cleantake`.

## One request per comment

A mention requests the current PR head, which the app fetches from GitHub. The comment can provide
duration, theme, title, focus, and editorial instructions as shown below; it cannot choose another
revision, execute tools, or override the repository allowlist. The default is one 30-second,
1920×1080 light-theme video, English, River narration, no music, and a matching thumbnail.
Planning uses `gpt-6.1-sol` with medium reasoning through Jan's Codex-managed ChatGPT login. When that
bridge is unavailable, it uses `anthropic/claude-haiku-5.5` through OpenRouter with zero data retention.

The app posts one response for the request:

1. A working message names the source revision and shows the settings. Generation waits for this
   acknowledgement. The job stays queued while the Mac is offline. An unavailable bridge produces an explicit failure; restore the bridge and post a new request.
2. On success, the same response becomes the video link.
3. On failure, the same response explains the failed step and includes a bounded, redacted error
   in a code block. Closed or fork PRs fail before model or narration calls.

The app reacts to the original PR description, not the trigger comment: 👀 while working, 👍 after
publication, or 😕 for a failed request on the current open head. It preserves other people's reactions
and does not edit the PR description. No status check, workflow job, or merge gate is added.

## After more commits

Pushing commits does **not** request another video. Post a new mention to request the updated head.
Editing an old comment does not create a request. Redelivering its webhook also does not create a
request, even if the PR head changed after the original comment.

Each new trigger comment has a separate job and response. An unchanged head, base, and request reuses retained media;
notification retries do not rerun paid generation. If the source changes during generation or
publication, the job stops rather than presenting a film as a review of the new head.

After a failure, fix the reported cause and post a new mention. Do not put credential values in
comments. A failed film may already have reusable narration or rendered media; keep those files.

## What does not trigger a video

- Ordinary issues, bots, read-only users, and non-enabled repositories.
- Mentions inside Markdown blockquotes, fenced or indented code, or inline code.
- Comment edits, PR pushes, reopened events, and unrelated event subscriptions.
- Inline review comments or review-thread replies. Use the PR Conversation tab instead.

New eligible PRs still use the existing automatic creation flow. Extra event subscriptions do not
turn on additional workflows or chat behavior.

## If no response appears

Confirm that the app registration has **Issues: Read-only** and subscribes to **Issue comment**.
The repository's installation must also accept the updated permission; saving the app registration
alone is not enough. Keep **Pull requests: Read and write** and metadata read. Posting tokens still
request only Pull requests write.

Check the requester's repository access and use a new, unquoted conversation comment. For delivery
errors, inspect the app's Recent deliveries, repair the cause, then redeliver that same webhook.
GitHub does not retry failed deliveries automatically. See [operations](operations.md) for the Mac,
ChatGPT connection, queue, retained media, and private-storage recovery steps.

The watch link needs no GitHub login. Anyone holding it can view until its seven-day expiry.
Do not publish viewing capabilities, storage links, credentials, or private runner diagnostics.

## Request changes

Automatic PR videos default to 30 seconds, light theme, River narration, and no music.
A writer can request a new version without changing the PR head:

```text
@cleantake
Duration: 30s
Theme: dark
Title: Retry policy explained
Focus: Explain the retry limit and the final failure state.
```

Duration accepts 30 or 60 seconds; theme accepts light or dark. The title is preserved
exactly. Focus and additional prose guide the planner within the PR evidence; they
do not authorize tools or unsupported factual claims. The voice remains River.
Every request has its own reply and a cache identity including its settings and base
revision, so a requested change cannot silently reuse an earlier video.
