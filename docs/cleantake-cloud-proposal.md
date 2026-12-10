# CleanTake and Nanoframes

Ship **CleanTake** as one team product. A creator installs one skill, names a brand and describes a film. CleanTake Cloud supplies the team’s ElevenLabs account and the GitHub App. Keep Nanoframes independently usable and bundle its small exporter with the skill. Changing models or narration providers should never require a new film project format.

| Area | Decision |
| --- | --- |
| Brand | Keep bundled brand folders and optional organization and repository defaults for colors, fonts, marks and voice. The brief can override them. |
| Claude Code, Codex and Pi | Ship one skill through three native adapters. The agent chooses its tools, scenes and checks and delivers a playable film with editable sources. |
| Creative workflow | Remove the setup skill, project CLI, frozen batches, selection records, required storyboard, copy checks and thumbnail approval. Remove the local editor from the install. Existing projects open with the [previous checkout](https://github.com/remotely-works/cleantake/tree/87d984b3204cd0b146824ac9a568a58ed5c0c1ae). |
| Hosted services | Keep team sign-in, brand resolution, managed narration, usage accounting and GitHub App delivery. The App keeps its own PR planning profile. Its authored scenes and existing hosted render bundles use the older Nanoframes CLI. |
| Website | Keep the site and both historical examples. Put the original prompts and synchronized players on the comparison page. |

The older Cloud branch also has FigCraft mapping, versioned storyboards and Slack review. The new skill has no dependency on those services. Retire the hosted endpoints after identifying any teams or integrations that still use them.

[Installation and team voice](../README.md) · [Current skill](../plugin/skills/cleantake/SKILL.md)

## What the two films establish

The [comparison page](../website/static/compare/index.html) contains two playable pairs. The invoice film asks whether a viewer can follow 48 separate downloads becoming one ZIP. The packaging film asks whether they can follow one skill source into three native packages and read the update commands. The verbatim batch request, expanded production brief and transcript are on the page.

The released films shipped in CleanTake 0.5.8 on December 1, using HyperFrames. They predate the change to Nanoframes and the Cloud branch at `87d984b`. For each new cut, Claude Code loaded the 0.8.0 plugin and ran `/cleantake:cleantake` with Opus 5.5. Each run received the archived request, production brief, original CleanTake brand and timed narration. We requested editable HTML for remote capture, resolved the local font paths, fitted one filename and removed an invented export-time figure. A separate Mac mini rendered the pictures with the plugin’s Nanoframes exporter. The original Darian narration and music were muxed back in. These runs exercise Claude authoring and rendering. Billing and first-time Cloud sign-in are separate from this comparison.

The Freehand paper reports a 5.1-point average gain and 49% lower cost against first-party harnesses across 11 model–benchmark settings. It did not study creative video quality. The two cuts here can support a judgment about legibility, faithfulness and taste. The archive has no matched end-to-end timing or token data from which to claim a CleanTake speedup. [Freehand, §4](https://arxiv.org/abs/2612.02442)

## Before broader team rollout

Verify a real member can produce one paid take and see its usage entry. Restrict default-org enrollment to verified team members or invitees and reserve estimated charges before synthesis to cover concurrent requests. For cost and quality claims, run both workflows from empty directories with the same model, effort, source and budget, then have teammates review the cuts blind.

### Reproduce a comparison export

Run from the CleanTake repository root with a checkout of Nanoframes at `ffc1ddad527d41b3038976ce9078799855987194`. Install that checkout’s browser dependencies once with `npm ci --prefix "$NF/browser"`. The two HTML files in `examples/comparison` are the editable picture sources. They reference the fonts shipped in the skill.

```sh
NF=/path/to/nanoframes
plugin/skills/cleantake/render 30 picture.mp4 node "$NF/browser/frames.mjs" examples/comparison/invoices.html 1920x1080 0:915
ffmpeg -i picture.mp4 -i website/static/videos/bulk-invoice-export-v1.mp4 \
  -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart comparison.mp4
```

For the packaging film, use `harnesses.html`, `0:954` and `one-skill-three-harnesses-v1.mp4`. The invoice pair runs 30.5 seconds and the packaging pair runs 31.8 seconds. Comparing each audio packet’s data hash, presentation time, decode time and duration returned an exact match within each pair.
