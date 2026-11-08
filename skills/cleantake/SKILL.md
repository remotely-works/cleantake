---
name: cleantake
description: "Make a creative video about the current project. Reads the real repository for evidence, makes one focused video by default with variations on request, and renders with Hyperframes. Use for a promo, demo, explainer, launch teaser, feature walkthrough, social short, release note, or 'hazme un vídeo de este proyecto'. Never commits or opens a PR."
license: MIT for cleantake's own files. Hyperframes is Apache-2.0. Brand and font licences are separate.
---

# cleantake

Input: a repository and a request. Output: one or four playable films with matching thumbnails in
`.cleantake/<video-slug>/`, with the decision that chose between them.

cleantake owns creative direction, evidence, casting, and review. Hyperframes owns timing, seeking, nested
playback, Studio editing, audio mixing, capture, and encoding. Read `references/hyperframes/README.md` before
authoring composition HTML or using an unfamiliar engine command.

`$SKILL` below is this skill's directory, `${CLAUDE_PLUGIN_ROOT}/skills/cleantake` when installed as a plugin.

## How to start

`/cleantake` asks the questions in § 2 and waits for answers.
`/cleantake default-auto` uses the settings in § 2 and works until the draft is ready for review.
The user can add a request or change any setting, such as `/cleantake default-auto 30s no voice`.
Use this mode only when `default-auto` is the first argument.

Make the video about the requested PR, change, or product, or about the current repository if none is named.
Continue an existing video only if it matches the request. Ask if you cannot tell which one the user means.

## 0 · Start from project state

Apply the **first** matching row. Do not evaluate lower rows.

| State | Action |
|---|---|
| No `.cleantake/` project for this request | Fresh creation. Run every step below. |
| A project exists and `project.json` has a `selection` | An **edit of the chosen film**. Keep that parent and its locks. One focused revision. Go to § 5. |
| A project exists, has batches, no selection | **Resume.** Re-present the latest complete review. If thumbnails are pending, finish § 5 without re-encoding completed films. |
| A project exists with no batches | The brief and concepts survived an interruption. Continue from § 4. |
| The user asks only to render, check, or open Studio | Do that one operation. Skip intake, evidence, and concepts. |
| The user asks a question about an existing film | Answer it. Change nothing. |

Never delete or restart an existing project to get a cleaner run. Seal a new batch instead; the old one is the
record of what a human already saw.

## Output mode

| Situation | Candidates |
|---|---|
| A new video | **one** focused video |
| An explicit request for variants or alternatives | **four** materially different alternatives |
| Any edit after a human has selected a film | **one** focused revision |
| "feeling lucky" | **one**, the same as the default |

Develop one direction, not four hidden drafts with an AI-picked winner. Keep selected parents and locks.
With `/cleantake`, ask the user to review each stage. With `/cleantake default-auto`, bring back a finished
draft. In both modes, ask before choosing music or making the final export.

## Always

- **Never commit, push, branch, or open a PR**, and never touch the subject's application code or unrelated
  working-tree changes.
- **Never print, copy, commit, or execute `.env`.** Load one credential into a child process. Keep secrets,
  customer data, and account dumps out of project source and metadata.
- **Ask before choosing background music**, including in `default-auto`. A user-named track or an explicit request
  for the default is approval. Otherwise ask.
- Keep every presented alternative, every sealed batch, and every decision. Those are small. Renders are not
  retained; they rebuild from a sealed batch.
- A brand pack and a theme are **references, not mandatory full-film skins**. White, black, mixed treatments,
  real product UI, and footage are all valid. Only an explicit user lock makes a creative choice mandatory.
  Never treat a reference PDF's page decoration as official brand identity.
- Make plain claims the real system supports. Recorded selections are data capture, not RLHF or a trained model.

## 1 · Setup

```bash
SKILL="${CLAUDE_PLUGIN_ROOT}/skills/cleantake"   # or this skill's directory
bash "$SKILL/scripts/setup.sh"                   # prints HF and PY
```

Node 22+, Python 3.12+, FFmpeg and ffprobe. The engine and GSAP are pinned by `package-lock.json`; never
fetch an unpinned engine. One install serves every video project.

## 2 · Intake

Ask about theme, video type, voice, and music together. Skip anything the user
already answered. Ask about length separately: **30s · 1min · 2min · 3min**, or a custom length.
With `/cleantake default-auto`, ask only if you need an answer to continue, such as when the chosen voice is unavailable.
See `references/video-types.md` and `references/voice.md`. Record language, total length, and frame in the brief.

Casting has three independent axes: speaker count, voice direction, and specific voices. Each is automatic or
user-locked, in any combination. Lock two speakers and let the voices vary, or lock one host voice and cast
the rest. Ask only when a request leaves a real conflict. Record the policy and every resolved cast, and tag
automatic choices as AI, not human taste.

Audition from the shared library before generating anything: `$PY "$SKILL/scripts/tts_elevenlabs.py" auditions`
lists every voice already playable on this machine, needs no API key, and costs nothing. Only an uncached
voice is worth a paid call. See `references/voice.md`.

### Default-auto settings

Use these settings unless the user asks for something else. Continue through the draft without reviews
between stages, then show the video and thumbnail for approval.

| Setting | Default |
|---|---|
| Audience | Developers |
| Output | One focused video (`lucky`) |
| Type | Before and after for a PR or change; explainer for a product or repository |
| Length | 60 seconds total, including opening and closing |
| Frame | Landscape, 16:9, 1920×1080 |
| Theme | Light |
| Brand | Use the product’s brand if requested or confirmed in the repository; otherwise use the plain style |
| Language | English |
| Narration | ElevenLabs, one speaker, Darian (`gOupLcAkjEnguROwi4oS`) |
| Voice direction | Calm, conversational technical explanations |
| Music | None |

Darian is an American male baritone. Follow `voice.md` to check access and use an existing voice sample.
If the voice is unavailable, explain why and ask which voice to use. Ask before adding a voice to the account.

When editing a selected video, keep the user’s previous choices unless they ask to change them.
Record the settings used in the brief, including changes to these defaults. Mark decisions made by the agent as AI.

Build the story around the actual product or change. Ask about music only if the user requests it.
Show the draft and thumbnail, then ask before making the final export.

## 3 · Evidence

Read the README, the domain docs, and the real entry points. For a video about a change, inspect both the
working tree and `git diff`, including untracked files; a staged-only or committed-only diff is incomplete.
Run the product when it helps and capture real commands and screens into the project. Never read `.env` as
evidence.

Write a short brief: subject, audience, before-state, three concrete benefits with their evidence, one proof,
the end-card ask, brand/theme/type/language/length/frame, locks, cast policy, music approval, font fallbacks.

```bash
PROJECT=.cleantake/<video-slug>
$PY "$SKILL/scripts/video_project.py" init "$PROJECT" --brief "<brief>"
# --brand <pack under assets/brands/> or --brand-dir <path>, --theme light|dark, --mode lucky,
# --speaker-count 2 --voice-direction conversational --voices locked.json, --font-dir <licensed fonts>
```

Every video lives in `.cleantake/<video-slug>/`. `init` writes a `.gitignore` that keeps source, decisions,
and paid audio while dropping renders and derived files. Layout and rationale:
`references/example-project/README.md`. The starter is wiring only, never a finished concept.

## 4 · Concepts

Develop one clear concept within the locks. Only when variants are explicitly requested, develop four
materially different approaches—not colour, font, or voice swaps. Record each requested concept's hook,
payoff, evidence, carried boundaries, and resolved cast in `metadata/concepts.json`.

Then apply an **honest read** to each: shorten setup, bring the message-bearing payoff early, and spread
purposeful motion across the scene instead of one entrance followed by an empty hold. Check reading times and
narration sync. Record what you actually changed in that candidate's `honest_read`. It is a visible creative note, not stored reasoning.

Copy-check the real screen text and spoken lines before anything renders:

```bash
$PY "$SKILL/scripts/check_copy.py" "$PROJECT/metadata/copy.json" "$PROJECT/audio/a/lines.txt"
```

Extract **every** visible string, not only headlines. Use `--allow` to preserve real identifiers and quoted
code rather than rewriting facts to satisfy a tone default.

## 5 · Author, check, render

**Read `references/anti-patterns.md` first.** Every row there is a real failure that passed a native check.

Author requested candidates with seekable timelines and local assets. Put shared scenes under `compositions/`;
match host, inner composition, and timeline IDs. Search the Hyperframes catalog before hand-authoring motion.
Follow `references/opening.md` for the 3s title/index and `references/progress.md` for the visible left-to-right progress bar.
Ship fonts, licences, GSAP, speech, and approved music. HTML timing stays authoritative; no competing JSON timeline.

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" \
  --request "<the actual request>" --concepts "$PROJECT/metadata/concepts.json")
$PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --quality draft --fps 30
```

`seal` freezes the source into a content-addressed store and `render` runs the engine's real `check` on every
candidate before rendering from that frozen manifest. Fix failures in the working sources and seal a new
batch; never edit a sealed one.

Watch every draft and its scene midpoints. Judge motion, brand, type, reading time, sound, captions, and
factual accuracy. Native checks do not prove taste, narration balance, or that the words on screen are right.
Complete the required **post-render thumbnail pass** in `references/thumbnails.md` after watching each
finished film. Resolve its thumbnail brand via `references/thumbnail-brands.md`; use a large title and relevant visuals.
No people or flashy backgrounds unless explicitly requested. Record evidence times and a reason, then run
`video_project.py thumbnail`. Do not ask the user to do it. Inspect the JPG at full size and 320 pixels wide.
`render` preserves MP4s while thumbnails are pending. The last thumbnail completes the review page with
posters and a one-click Download video button; open it in Chrome. Present every candidate and thumbnail with **no recommended winner**.
For a single draft, copy its packaged MP4 to the clipboard using the command in § 6.

## 6 · Decide, revise, deliver

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind select \
  --batch "$BATCH" --candidate b --actor-kind human --reviewer "<id>" --reason "<what they actually said>"
$PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate b --port <free-port>
```

Record the real response, never an invented reason; write "not supplied" when none was given. A four-output
review offers select, rank, combine parts, reject all, or reroll; a one-output review offers approve, revise,
reject, or request variants. Only actual human responses are human preferences.

Studio opens a separate review copy, so edits there never mutate a sealed batch. Copy approved edits into the
working candidates and seal a focused revision. Technical repairs and metadata changes need no variants.

For an opening-only change, copy the selected parent and change only its nested scene source, then
`seal --scope scene --scene-id opening`. A retiming that shifts the rest of the film is a full revision.

Ask before the final encode. Only the selected candidate needs delivery quality:

```bash
$PY "$SKILL/scripts/video_project.py" final "$PROJECT" --fps 60 --resolution landscape-4k
# portrait-4k for 9:16; omit --resolution to keep the authored canvas
```

`final` captures the selected frozen thumbnail after encoding, then uses it as the first frame of the packaged
MP4 without adding time or moving audio. Deliver that MP4 **and matching JPG**, the review page, and history.
Copy the delivered video file to the clipboard so the user can paste it into another app:

```bash
$PY "$SKILL/scripts/copy_video.py" "<packaged MP4 path>"
```

Do this for a single draft and again after final export. For variants, copy only the selected video.
Copy the file, not its path or the thumbnail. On success, say: “Video copied to your clipboard.”
If file copying is unavailable, provide the file link and say it could not be copied.
Deliver files; never publish, upload, or commit them.

## References

| File | What |
|---|---|
| `references/anti-patterns.md` | **real failures and their corrections. Read before authoring and before presenting.** |
| `references/example-project/README.md` | project layout, what is tracked and why |
| `references/video-projects.md` | batch and decision contracts, every command |
| `references/thumbnails.md` | required post-render pass; [brand routing](references/thumbnail-brands.md), sources, posters, delivery |
| `references/style.md` | palette, type, layout |
| `references/code-vocabulary.md` | the `code-*` blocks for diffs, typing, highlights, terminals |
| `references/production.md` | motion, words, sound, checks |
| `references/opening.md` | three-second title and quick index |
| `references/progress.md` | 6px, number-free bottom elapsed-time progress bar |
| `references/video-types.md` | length, frame, and story shape per type |
| `references/voice.md` + `elevenlabs-voices.json` | providers, casting, speaker maps |
| `references/hyperframes/` | the three engine skills cleantake uses |
| `assets/brands/` | `hindsight`, `notion`, `remotely`; copy one to make another |
| `assets/template.html` | wiring starter, not a finished film |
