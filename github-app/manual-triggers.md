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
revision, execute tools, or override the repository allowlist. The default is one planner-timed
1920×1080 light-theme video, English, River narration, no music, and a matching thumbnail.
Planning uses `claude-opus-5-5` with medium reasoning on the Claude subscription bridge. OpenRouter, with zero data retention, is the fallback.
Rendering runs in a hosted Cloudflare Container; we pay for narration and fallback planning.

The app posts one response for the request:

1. A working message names the source revision and shows the settings. Generation waits for this
   acknowledgement. A planning failure is reported explicitly; fix the cause and post a new request.
2. On success, the same response becomes the video link.
3. On failure, the same response explains the failed step and includes a bounded, redacted error
   in a code block. Closed or fork PRs fail before model or narration calls.

The app reacts to the original PR description, not the trigger comment: 👀 while working, 👍 after
publication, or 😕 for a failed request on the current open head. It preserves other people's reactions
and does not edit the PR description. No status check, workflow job, or merge gate is added.

## Show a real UI interaction or screenshot

In the same PR conversation comment as `@cleantake`, type `Before:` or `After:` on its own line and paste the corresponding screenshot underneath it in GitHub’s editor. Use both labels for a comparison, or just one for a single screen. `Demo:` works for a single interaction. PNG, JPEG, WebM and MP4 files up to 10 MiB each are supported. Recordings play at 12 fps for up to 20 seconds, without their original audio, then hold the last frame. Before opening the PR, you can also put labelled attachments in its description: the planner chooses which help. An explicit attachment in a manual request takes precedence for that role. CleanTake can also record its public setup selector directly: use `Demo: https://cleantake.dev/#start`. When the installation component or prompt changes in the CleanTake repo, the renderer offers that take automatically. This shows the *shipped* app, not the unmerged head. Other sites and signed-in flows need an authorized recording; the renderer never executes PR code or browses arbitrary links. Add a sentence explaining what the viewer should notice.

```text
@cleantake Show how the repository controls changed.
Before:
![Repository settings before](https://github.com/user-attachments/assets/…)
After:
![Repository settings after](https://github.com/user-attachments/assets/…)
```

A direct image link from Cloudflare R2 also works after either label. Use a short-lived, read-only link for a private object. The planner sees the images and the PR evidence. The renderer shows the supplied captures at their original aspect ratio during narration. If an image cannot be read, the bot reports the failure on the PR before planning or narration.

## After more commits

Pushing commits does **not** request another video. Post a new mention to request the updated head.
Editing an old comment does not create a request. Redelivering its webhook also does not create a
request, even if the PR head changed after the original comment.

Each new trigger comment has a separate job, container, and response, and renders from the start. If the source changes during generation or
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
GitHub does not retry failed deliveries automatically. See [operations](operations.md) for the renderer,
planning, queue, and private-storage recovery steps.

The watch link needs no GitHub login. Anyone holding it can view until its seven-day expiry.
Do not publish viewing capabilities, storage links, credentials, or private runner diagnostics.

## Request changes

The planner chooses the story and runtime. Automatic PR videos use the light theme, River narration, and no music.
A writer can request a new version without changing the PR head:

```text
@cleantake
Theme: dark
Title: Retry policy explained
Focus: Explain the retry limit and the final failure state.
```

An optional duration such as `Duration: 45s` or `Duration: 2 minutes` guides the script. Actual runtime follows the recorded speech. Theme accepts light or dark. The title is preserved
exactly. Focus and additional prose guide the planner within the PR evidence; they
do not authorize tools or unsupported factual claims. The voice remains River.
Every request has its own reply and a cache identity including its settings and base
revision, so a requested change cannot silently reuse an earlier video.
