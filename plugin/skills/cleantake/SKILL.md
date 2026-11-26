---
name: cleantake
description: "Make a creative video about the current project. Reads the real repository for evidence, makes one focused video by default with variations on request, and renders with Hyperframes. Use for a promo, demo, explainer, launch teaser, feature walkthrough, social short, release note, or 'hazme un vídeo de este proyecto'. Never commits or opens a PR."
license: MIT for cleantake's own files. Hyperframes is Apache-2.0. Brand and font licences are separate.
---

# cleantake

Input: a repository and a request. Output: one or four playable films with matching thumbnails in
`$PROJECTS/<repo>/<video-slug>/`, with the decision that chose between them. `$PROJECTS` is the films folder the
user chose at setup, `~/Cleantake-projects` by default: outside the repository and visible in Finder. cleantake
writes nothing into the subject repository.

cleantake owns creative direction, evidence, casting, and review. Hyperframes owns timing, seeking, nested
playback, audio mixing, capture, and encoding. § Docs by step, at the end, names what to read at each step.

`$SKILL` below is the absolute directory containing this loaded `SKILL.md`. Resolve it from the skill path
provided by the harness, not from the subject repository or a harness-specific environment variable.

## How to start

Load this skill with `/cleantake` in Claude Code, `$cleantake:cleantake` in the native Codex plugin,
or `/skill:cleantake` in Pi. In Codex, select the installed skill with `$` or `/skills` if needed.
The examples below use `/cleantake` as shorthand for any of these entry points. Treat the text after the
entry point as the request. A plain-language request to use this skill works too.

`/cleantake` asks the questions in § 2 and waits for answers.
`/cleantake default-auto` uses the settings in § 2 and works until the draft is ready for review.
The user can add a request or change any setting, such as `/cleantake default-auto 30s no voice`.
Use this mode only when `default-auto` is the first argument.

Make the video about the requested PR, change, or product, or about the current repository if none is named.
Continue an existing video only if it matches the request. Ask if you cannot tell which one the user means.
Other films are a record, not a template. Start every new film with `init`. To reuse a past film's look, use
its brand kit (`--brand`). When the user asks for one "like the last one", copy that film's `styles/` and the
components they name, never its scenes, narration, scripts, or evidence, and say which film it came from in the brief.

## Optional: the clean_video editor

CleanTake never needs the editor. clean_video is an optional local app (from the cleantake repository, started with
`npm run dev`) that shows the same project folder with a timeline, layers, comments and its own agent, Clippy.
Check for it once per session with `node "$SKILL/scripts/clean-video.mjs" capabilities`; a connection error, or an
`apiVersion` other than 1 (see `CONTRACT.md` at the plugin root), means you present and revise without it. When it is running, edits made there land in the same working
source; seal them as the next batch like any other edit. Before a revision, read the human's editor comments with
`node "$SKILL/scripts/clean-video.mjs" context <project-id>` and treat them as feedback. Do not start, install or
configure the editor as your review tool. When the editor is itself the subject of the film, running it to capture
real screens is evidence like any other product.

## 0 · Start from project state

Apply the **first** matching row. Do not evaluate lower rows.

| State | Action |
|---|---|
| No project for this request in `$PROJECTS/<repo>/` | Fresh creation. Run every step below. |
| A project exists and `project.json` has a `selection` | An **edit of the chosen film**. Keep that parent and its locks. One focused revision. Go to § 5. |
| A project exists, has batches, no selection | **Resume.** Re-present the latest complete review. If thumbnails are pending, finish § 5 without re-encoding completed films. |
| A project exists with no batches | The brief and concepts survived an interruption. Continue from § 4. |
| The user asks only to render, check, or open the editor | Do that one operation. Skip intake, evidence, and concepts. |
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
SKILL="<absolute directory containing the loaded SKILL.md>"  # replace with the actual skill path
bash "$SKILL/scripts/setup.sh"  # prints HF, PY, DOCS, PROJECTS and PROJECTS_SOURCE
```

`PROJECTS` is where films go. `PROJECTS_SOURCE=default` means the user has not chosen a folder yet: ask once,
offering `~/Cleantake-projects` (recommended: always writable, no macOS permission prompt, never offloaded by
iCloud) or a folder they name, then save the answer, which every later session and the editor reuse:

```bash
bash "$SKILL/scripts/setup.sh" --projects "<folder>"
```

Pass on any warning it prints (a temporary folder is emptied by macOS; Documents and Desktop ask for permission
and may be offloaded by iCloud). In `default-auto`, do not ask: use the default and say in the report where the
film is and how to choose another folder. With `saved` or `env`, never ask. A new folder does not move existing films.

Node 22+, Python 3.12+, FFmpeg and ffprobe. The engine and GSAP are pinned by `package-lock.json`; never
fetch an unpinned engine. One install serves every video project.

## 2 · Intake

Ask about theme, video type, voice, and music together. Skip anything the user
already answered. Ask about length separately: **30s · 1min · 2min · 3min**, or a custom length.
A length is a target with a margin of one sixth either way, at most 15 s (30s means 25–35 s; 3min means 2:45–3:15); see `references/video-types.md` § Length.
With `/cleantake default-auto`, ask only if you need an answer to continue, such as when the chosen voice is unavailable.
See `references/video-types.md` and `references/voice.md`. Record language, total length, and frame in the brief.
In `/cleantake`, read the evidence first, then ask three questions in one round: **length**, **Visual approach**
(the two or three packs from `references/packs.md` that fit, each with one line on how it would feel, plus the
`video_project.py gallery` page so they can watch each pack), and **Call to action** (two
or three kinds with the real command or URL in each option, from `references/cta.md`; best fit first and
recommended). When the user describes motion loosely, name it from the vocabulary first.

Casting has three independent axes: speaker count, voice direction, and specific voices. Each is automatic or
user-locked, in any combination. Lock two speakers and let the voices vary, or lock one host voice and cast
the rest. Ask only when a request leaves a real conflict. Record the policy and every resolved cast, and tag
automatic choices as AI, not human taste.

Audition from the shared library before generating anything: `$PY "$SKILL/scripts/tts_elevenlabs.py" auditions`
lists every voice already playable on this machine, needs no API key, and costs nothing. Only an uncached
voice is worth a paid call. With no ElevenLabs key, narrate with the free local Kokoro voice
(`$PY "$SKILL/scripts/tts_kokoro.py"`); never stop only because a key is missing. See `references/voice.md`.

### Default-auto settings

Use these settings unless the user asks for something else. Continue through the draft without reviews
between stages, then show the video and thumbnail for approval.

| Setting | Default |
|---|---|
| Audience | Developers |
| Output | One focused video (`lucky`) |
| Type | Before and after for a PR or change; explainer for a product or repository |
| Length | About 60 seconds total (50–70 s), including opening and closing |
| Frame | Landscape, 16:9, 1920×1080 |
| Theme | Light |
| Brand | A pack only when the user asks for one or the subject repository's own instructions (`AGENTS.md`, `CLAUDE.md`) name it; otherwise the plain style. A kit in `$PROJECTS/<repo>/templates/`, the owner's organization, or a passing mention of a brand's colours or fonts is not confirmation. The thumbnail brand is resolved separately (`references/thumbnail-brands.md`), so a branded cover over a plain film is expected |
| Language | English |
| Narration | One speaker. ElevenLabs Darian (`gOupLcAkjEnguROwi4oS`) when `ELEVENLABS_API_KEY` is set; otherwise Kokoro `af_heart`, free and local (`voice.md` § Kokoro) |
| Voice direction | Calm, conversational technical explanations |
| Music | None |
| Visual approach | The pack for the video type (`packs.md`: `developer` for changes, `product` for explainers, `launch` for teasers, `editorial` for non-technical updates) and a shot per scene from the evidence, recorded as AI |
| Call to action | **Try it**: the real URL, package, or command to try the product, from the README; for a change video, how to get that change. A repository's own CTA instructions win (`cta.md`) |
| Review | `check` warnings fixed or justified, review sheets read, then the film opened with `studio` |

Darian is an American male baritone. Follow `voice.md` to check access and use an existing voice sample.
With no key in the shell or the subject's `.env`, do not ask: use Kokoro and say so in the report. If a key
exists but Darian is unavailable, explain why and ask which voice to use. Ask before adding a voice to the account.

When editing a selected video, keep the user’s previous choices unless they ask to change them.
Record the settings used in the brief, including changes to these defaults. Mark decisions made by the agent as AI:
in `default-auto`, pass no casting flags to `init`, because those record user locks.

## 3 · Evidence

Read the README, the domain docs, and the real entry points. For a video about a change, the "before" is what
the change replaces (for a PR, its base), not an earlier commit on the same branch. Read the whole change,
including uncommitted and untracked files: a staged-only or committed-only diff is incomplete.
Run the product when it helps and capture real commands and screens into the project. Never read `.env` as
evidence.

Name delivered files `<repo>-<video-type>-<title>.mp4`, for example
`cleantake-pr-diff-progress-modes-and-clipboard.mp4`. Pass `--video-type pr-diff` for PR changes,
`product` for product explainers, or another clear type. The repository name comes from Git; use
`--repo-name` if the subject is a different repository. Give each concept a short, descriptive title;
use `filename_title` when its on-screen title would make a vague filename. Thumbnails use the same name.

When the user gives a reference film ("make it feel like this"), measure it before writing concepts and put its
numbers in the brief: `$PY "$SKILL/scripts/video_project.py" reference "$PROJECT" <video> --note "<what they
want from it>"`, adding `--move START,END,X,Y,W,H` for a move whose timing matters. Later renders print their
pacing beside it. Copy its rhythm and feel, never its content.

Write a short brief: subject, audience, before-state, three concrete benefits with their evidence, one proof,
the call to action with its exact command or URL and where it came from (`references/cta.md`), brand/theme/type/language/length/frame, locks, cast policy, music approval, font fallbacks.

```bash
PROJECT="$PROJECTS/$(basename "$(git rev-parse --show-toplevel)")/<video-slug>"
$PY "$SKILL/scripts/video_project.py" init "$PROJECT" --brief "<brief>"   # run from the subject repository
# --brand <pack: the copy in $PROJECTS/<repo>/templates/ wins; a bundled one is copied there on first use>
# or --brand-dir <path>, --theme light|dark, --mode lucky,
# --speaker-count 2 --voice-direction conversational --voices locked.json, --font-dir <licensed fonts>
```

`init` records the subject repository (`--repo`, default the current folder) in `project.json`, so evidence
and file names still point at it. It also writes a `.gitignore` that keeps source, decisions, and paid audio
and drops renders, for anyone who puts the projects folder under version control. Layout and rationale:
`references/example-project/README.md`. The starter is wiring only, never a finished concept.

## 4 · Concepts

Develop one clear concept within the locks. Only when variants are explicitly requested, develop four
materially different approaches—not colour, font, or voice swaps. Record each requested concept's hook,
payoff, evidence, carried boundaries, and resolved cast in `metadata/concepts.json`.

Then apply an **honest read** to each: shorten setup, bring the message-bearing payoff early, and spread
purposeful motion across the scene instead of one entrance followed by an empty hold. Check reading times and
narration sync. Record what you actually changed in that candidate's `honest_read`. It is a visible creative note, not stored reasoning.

Choose a shot per scene from its evidence (`references/motion-vocabulary.md`), not one layout for the whole
film, and record them in the candidate's `shots`. Pick each scene's block from the film's pack by what the scene must
communicate (`references/packs.md` § Scene intents) and record the pack in `pack`; for a change, include the
**code becomes the feature** beat when the code drives something visible. Record its `cta` (`references/cta.md`); the last scene is
that end card. Write each scene's timeline with `references/choreography.md`, build each move with
`references/motion.md`, and state the moves that matter in `candidates/<c>.motion.json` (`references/engine.md`).
`seal` rejects a candidate without `pack`, `shots`, or `cta`, and warns about blocks outside the pack. These passes run in `default-auto` too; that mode skips
questions, not craft.

Copy-check the real screen text and spoken lines before anything renders:

```bash
$PY "$SKILL/scripts/check_copy.py" "$PROJECT/metadata/copy.json" "$PROJECT/audio/a/lines.txt"
```

Extract **every** visible string, not only headlines. Use `--allow word,word` (one comma-separated value) to
preserve real identifiers and quoted code rather than rewriting facts to satisfy a tone default.

## 5 · Author, check, render

**Read `references/anti-patterns.md` first.** Every row there is a real failure that passed a native check.

Narrate with `references/voice.md`: the script in `$PROJECT/audio/a/lines.txt`, one WAV per line beside it, and
word times from `transcribe`, before you time the scenes.

Author requested candidates with seekable timelines and local assets. Read
`$DOCS/hyperframes/references/format.md` before the first scene, and `references/engine.md` § Paths. Put shared scenes under `compositions/`;
match host, inner composition, and timeline IDs. Use the engine as `references/engine.md` maps it: blocks from the curated catalog
(`video_project.py catalog`, `references/catalog.json`) before hand-written motion, `capture` for real screens, word times from `transcribe`, and motion intent in
`candidates/<c>.motion.json`. Follow `references/opening.md` for the 3s title/index and the visible left-to-right progress bar.
Ship fonts, licences, GSAP, speech, and approved music. HTML timing stays authoritative; no competing JSON timeline.

Look before you seal. `preview` stages the working candidate exactly as `render` will, runs `check`, and writes
frames to `out/preview/<c>/` without sealing; a full render takes minutes, a preview seconds:

```bash
$PY "$SKILL/scripts/video_project.py" preview "$PROJECT" --candidate a            # the review set: scenes, seams, phone
$PY "$SKILL/scripts/video_project.py" preview "$PROJECT" --candidate a --at 2.5,14  # only these instants
```

Fix what the frames and warnings show, then seal once:

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" \
  --request "<the actual request>" --concepts "$PROJECT/metadata/concepts.json")
$PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --quality draft --fps 30
```

`seal` freezes the source into a content-addressed store and `render` runs the engine's real `check` on every
candidate before rendering from that frozen manifest. Fix failures in the working sources and seal a new
batch; never edit a sealed one. `render` prints every check warning (`line_unread`, `dead_stretch`,
`text_below_floor`, contrast, motion) and writes the engine's review sheets to `out/reviews/<batch>/<c>/`.
Fix each warning or keep it on purpose and say why. A passing check with warnings is not a clean draft.
`render` also measures the rendered MP4's pacing: a median still stretch over 4 s or any over 8 s (end card
excluded) reads as a slideshow. Add beats the eye can see, or name the deliberate holds in `honest_read`.

Read the review sheets with `$DOCS/hyperframes/references/review.md`: the beat sheet, every
seam strip, and the phone sheet. Watch every draft and its scene midpoints. Judge motion, brand, type, reading time, sound, captions, and
factual accuracy against `references/taste.md`. Native checks do not prove taste, narration balance, or that the
words on screen are right. When a render is slow or preview and render disagree, use `references/render-performance.md`.
Complete the required **post-render thumbnail pass** in `references/thumbnails.md` after watching each
finished film. Resolve its thumbnail brand via `references/thumbnail-brands.md`; use a large title and relevant visuals.
No people or flashy backgrounds unless explicitly requested. Record evidence times and a reason, then run
`video_project.py thumbnail`. Do not ask the user to do it. Inspect the JPG at full size and 320 pixels wide.
`render` preserves MP4s while thumbnails are pending. The last thumbnail completes the review page with
posters and a one-click Download video button. Present every candidate and thumbnail with **no recommended winner**.

**Show the film.** For a single draft, first copy its packaged MP4 to the clipboard (§ 6), then open it:

```bash
$PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate a
```

`studio` opens clean_video when it is running and prints `clean_video: <url>`; otherwise it opens the review page and
prints `review: <file>`. Tell the user, in one short message: the video is copied to their clipboard, and where it is
open. In clean_video they can comment on a frame or range, draw on the picture, or ask Clippy for a change; on the
review page they reply to you in chat. Also link the packaged MP4 and the review page. With variants, open the review
page to compare them.


## 6 · Decide, revise, deliver

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind select \
  --batch "$BATCH" --candidate b --actor-kind human --reviewer "<id>" --reason "<what they actually said>"
$PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate b
```

Record the real response, never an invented reason; write "not supplied" when none was given. A four-output
review offers select, rank, combine parts, reject all, or reroll; a one-output review offers approve, revise,
reject, or request variants. Only actual human responses are human preferences.

Sealed batches stay immutable. When the user says "change this" or "the selected card" and clean_video is
running, read their comments and selection with `clean-video.mjs context` instead of guessing from a screenshot;
without it, ask them to name the scene and time. Seal a focused revision from the approved edits. Technical repairs and metadata changes
need no variants. Seal a repair that must not change the picture (loudness, narration level, music bed,
metadata, packaging) with `--picture-unchanged-from <batch>`: `render` compares each frame with that batch's
render and blocks the review if the picture moved.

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

## Docs by step

Read a doc when its step starts, not all at once. `$DOCS` is the engine's own documentation (`references/engine.md`).

| Step | Read |
|---|---|
| 2 · Intake | `references/video-types.md` (length, frame, story shape), `references/cta.md`, `references/packs.md` (visual approach) |
| 3 · Evidence and brief | `references/cta.md` § Finding the target; `references/example-project/README.md` for the project layout |
| 4 · Concepts | `references/motion-vocabulary.md` (shots), `references/packs.md` (blocks), `references/code-vocabulary.md` (code beats), `references/choreography.md` |
| 5 · Narration | `references/voice.md` |
| 5 · Author | `references/anti-patterns.md` first; `references/engine.md`; `$DOCS/hyperframes/references/format.md`; `references/motion.md`, `references/opening.md`, `references/style.md` |
| 5 · Review | `references/taste.md`, `$DOCS/hyperframes/references/review.md`; `references/render-performance.md` only when a render is slow or wrong |
| 5 · Thumbnail | `references/thumbnails.md`, `references/thumbnail-brands.md` |
| 6 · Decide, revise, deliver | `references/video-projects.md` (decisions, music approval, scene-only edits, final) |

`assets/brands/` holds the `hindsight`, `notion` and `remotely` packs; `assets/starter/` is the wiring starter
`init` copies (a root with the progress bar and two scenes mounted from `compositions/`), not a finished film.
