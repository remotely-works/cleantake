# Make CleanTake the team service for Nanoframes

Keep **one CleanTake product**. A teammate opens Claude Code, asks for a film in the Remotely brand, and gets a playable file. They sign in to CleanTake once if the film needs a company voice. Nanoframes stays independently usable. The Claude plugin and the Cloud service have separate builds because only the service can hold the company’s ElevenLabs key. They can ship from this repository. A second customer-facing package would give the teammate another installation decision without adding a capability.

## What earns its place

| Surface | Decision | What the teammate gets |
| --- | --- | --- |
| Brand | Keep the actual marks, licensed fonts, light/dark starting colors, optional voice and a short brand note. Resolve an explicit film choice first, then a repository override, then the team default. An unaffiliated local project can supply its own folder. | “Use Remotely” picks the existing assets. “Use Hindsight for this one” overrides them. Layout, pacing, number of shots and use of real UI stay open. |
| Claude Code | Keep one command at cutover. Give it the brief, resolved brand and the upstream Nanoframes prompt. It can write HTML, run FFmpeg, edit footage or use the upstream frame exporter. | A playable film and editable source in the configured films folder. One revision can be an ordinary edit. |
| Narration | Keep device sign-in, org membership, the creator role and the server-side ElevenLabs call. Return a standard WAV and optional word timings. Keep the approved take with the film. | A member can request a voiceover without creating an ElevenLabs account, receiving an API key or paying for the same take during picture edits. |
| GitHub App | Keep signed events, installation and repo scoping, duplicate-job protection, isolated remote execution and private video links. Start the pilot with the existing explicit PR request. Make automatic generation a per-repo choice. | A maintainer can ask for a film in the PR and receive its watch link there. Use the same brand lookup and narration service as Claude. The hosted planner can remain OpenRouter. |
| Website | Keep the existing site and its released films. Add the comparison alongside them. | A reviewer can judge the change before the install instructions or homepage promise changes. |

The branch already has [brand resolution](../ee/cloud/lib/brand.mjs), [device sign-in](../ee/cloud/lib/auth.mjs), a [managed narration route](../ee/cloud/app/v1/voice/narrate/route.ts), the [local client](../plugin/skills/cleantake/scripts/cloud.py) and [PR jobs](../github-app/src/video-api.mjs). Most of the work is removing coupling between these pieces and the old film format.

## What to retire

- **From every new film:** guided/default-auto modes, intake questionnaires, fixed candidate counts, mandatory screen maps and FigCraft round trips, pose boards, motion packs, the copy gate, sealed batches, actor-tagged decisions and mandatory thumbnail-first-frame packaging. A brief can still request four options, captions, a poster or 4K. Those become deliverables for that film.
- **From standard installation:** the local editor, Clippy, FigCraft, the old engine CLI and a Python environment for every media tool. Keep the editor available with the old renderer for existing projects. Keep Codex/Pi adapters available on the legacy release during the Claude pilot.
- **From the new Cloud path:** inventory crawling, storyboard synchronization, per-shot planning APIs, a second review UI, Slack administration and seat checkout as prerequisites for a team film. Retain the usage ledger for shared spending. Keep existing paid customers and integrations working during migration.
- **From CleanTake's responsibilities:** renderer-specific authoring rules, a second scene clock, automatic context pruning and fixed creative timeouts. Claude owns its session and context. A hosted job can still have a cost ceiling, cancellation and infrastructure time limits.

The published CleanTake main branch pins Nanoframes as an npm package and calls its old CLI. Upstream now ships a shell exporter and an optional browser frame producer. Replacing the SHA in the old lockfiles would break their callers. New films can use the new interface immediately. Preserve the old dependency for the editor and archived projects until those callers retire. [Upstream rendering interface](https://github.com/jcllobet/nanoframes/tree/ffc1ddad527d41b3038976ce9078799855987194) · [Existing Cloud render worker](../ee/cloud/worker/server.mjs)

## Try the pilot

From this checkout, run the following and enter a brief in the new Claude Code session.

```sh
npm run build:plugins -- --target claude
claude --plugin-dir ./dist/claude/plugin
```

```text
/cleantake:make Make a 30-second walkthrough of this change for the team. Use Remotely and narrate it.
```

The opt-in command uses the existing brand files, Cloud client and merged Nanoframes authoring prompt. The release still supports the old command and its project format. The new command can accept a brand folder or synced organization defaults today. The Cloud API also supports repository overrides; wiring that lookup into automatic local selection is part of cutover. [Pilot command](../plugin/commands/make.md)

## What the two films establish

The [comparison page](../website/static/compare/index.html) contains two playable pairs. The invoice film asks whether a viewer can follow 48 separate downloads becoming one ZIP. The packaging film asks whether they can follow one skill source into three native packages and read the update commands. The verbatim batch request, expanded production brief and transcript are on the page.

The baseline is the pair Remotely actually published in CleanTake 0.5.8 on December 1, backed by HyperFrames. CleanTake 0.6.0 on main subsequently moved to the older Nanoframes CLI. The Cloud branch used for this pilot starts at 87d984b. The new pictures were authored in Codex using the pilot direction and rendered on a separate Mac mini with Nanoframes ffc1dda. Both sides use the original CleanTake product look, Darian take, music, resolution and frame count. These are historical replays with the soundtrack held fixed. Neither film exercises first-time cloud sign-in.

The Freehand paper reports a 5.1-point average gain and 49% lower cost against first-party harnesses across 11 model–benchmark settings. It did not study creative video quality. The two cuts here can support a judgment about legibility, faithfulness and taste. The archive has no matched end-to-end timing or token data from which to claim a CleanTake speedup. [Freehand, §4](https://arxiv.org/abs/2612.02442)

## Cutover decision

1. **Prove the team path.** On a clean machine, an invited creator signs in, requests a short line, plays the WAV and sees one usage entry. An unaffiliated account must be denied. Today the OAuth helper can enroll a new sign-in as a creator of the default organization. Restrict enrollment to verified team membership or an explicit invite before enabling shared spend more broadly. Reserve the estimated charge before dispatch and reconcile it on completion so concurrent requests and retries respect the budget. The current proxy checks prior usage, then records cost after synthesis. [Account enrollment](../ee/cloud/lib/auth.mjs) · [Spend check](../ee/cloud/lib/billing.mjs) · [Voice proxy](../ee/cloud/lib/proxies.mjs)
2. **Measure a fresh paired run.** Give the shipping workflow and the pilot the same two prompts, Claude model and effort, repository snapshots, brand assets, media and budget. Use separate empty work directories and alternate run order. Record elapsed time to first playable MP4, tokens, provider charges, retries and required human interventions. Have teammates review unlabeled pairs for factual accuracy, brand fit and whether they can explain the demonstrated action. Repeat when the preference is mixed. Measure the narration path separately from picture-only exports.
3. **Switch new work first.** If the team prefers or accepts the pictures, creator sign-in works, and the pilot reduces work or cost, route the primary Claude command to the pilot. Port one GitHub App job to the new renderer and verify its private watch link before switching automatic jobs. Freeze the old editor and renderer at a tagged version. Keep old projects playable and editable there, with an explicit copy for any migration. Remove the legacy pipeline from the default install after a representative archived film reopens and exports successfully.

### Reproduce a comparison export

Run from the CleanTake repository root with a checkout of Nanoframes at `ffc1ddad527d41b3038976ce9078799855987194`. Install that checkout’s browser dependencies once with `npm ci --prefix "$NF/browser"`. The two HTML files in `examples/comparison` are the editable picture sources. They reference the fonts already shipped on the site.

```sh
NF=/path/to/nanoframes
"$NF/render" 30 picture.mp4 node "$NF/browser/frames.mjs" examples/comparison/invoices.html 1920x1080 0:915
ffmpeg -i picture.mp4 -i website/static/videos/bulk-invoice-export-v1.mp4 \
  -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart comparison.mp4
```

For the packaging film, use `harnesses.html`, `0:954` and `one-skill-three-harnesses-v1.mp4`. The invoice pair runs 30.5 seconds and the packaging pair runs 31.8 seconds. Comparing each audio packet’s data hash, presentation time, decode time and duration returned an exact match within each pair.
