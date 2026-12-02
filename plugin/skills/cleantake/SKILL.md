---
name: cleantake
description: "Make a creative video about the current project. Maps real product screens from the repository into an interactive infinite-canvas storyboard (with optional FigCraft export), makes one focused video by default with variations on request, and renders with Nanoframes. Use for a promo, demo, explainer, launch teaser, feature walkthrough, social short, release note, or 'hazme un vídeo de este proyecto'. Never commits or opens a PR."
license: MIT for cleantake's own files. Nanoframes is MIT. Brand and font licences are separate.
---

# cleantake

Input: a repository and a request. Output: one or four playable films with matching thumbnails in
`$PROJECTS/<repo>/<video-slug>/`, with the storyboard and decisions that shaped them. `$PROJECTS` is the films
folder chosen at setup (`~/Cleantake-projects` by default): outside the repository and visible in Finder.
cleantake writes nothing into the subject repository.

cleantake owns creative direction, repository evidence, product screen mapping, casting, sealed batches, and
review. **Nanoframes** owns the film clock, HTML scenes, named poses, seekable motion, FigCraft storyboards,
Retina/4K capture, Eleven v3/Kokoro narration, captions, SFX search, audio mixing, rendering, and export audit.
§ Docs by step names what to read at each step.

`$SKILL` below is the absolute directory containing this loaded `SKILL.md`. Resolve it from the skill path
provided by the harness, not from the subject repository or a harness-specific environment variable.

## How to start

Load this skill with `/cleantake` in Claude Code, `$cleantake:cleantake` in the native Codex plugin,
or `/skill:cleantake` in Pi. The examples below use `/cleantake` as shorthand for any entry point. Treat text
after the entry point as the request.

- `/cleantake` runs the **guided** flow: asks intake questions, presents the mapped product screens and FigCraft
  storyboard for selection/refinement, presents static pose boards before animating, and asks before music or
  final 4K export.
- `/cleantake default-auto` uses the settings in § 2 and runs autonomously through repo screen mapping,
  storyboard push/pull, HTML scenes + poses, motion, voice + captions, cohesive SFX, Rough review, and thumbnail
  packaging until the draft is ready for review. The user can override any setting, e.g.
  `/cleantake default-auto 30s no voice`. Use this mode only when `default-auto` is the first argument.

Make the video about the requested PR, release window, change, or product, or about the current repository if
none is named. Continue an existing video only if it matches the request. Start every new film with `init`.

## Optional: the clean_video editor

CleanTake never needs the editor. clean_video is an optional local app (`npm run dev` in the cleantake repo)
that opens the same Nanoframes project folder (`film.mjs`, `edit/shot-plan.json`, `scenes/*.html`) with a live
scrubber, timeline, layer inspection, comments, version history, and Clippy. Check once per session with
`node "$SKILL/scripts/clean-video.mjs" capabilities`; a connection error or an `apiVersion` other than `2`
(`engine: "nanoframes"`) means you present and revise without it. Before a revision, read editor comments with
`node "$SKILL/scripts/clean-video.mjs" context <project-id>`.

## 0 · Start from project state

Apply the **first** matching row. Do not evaluate lower rows.

| State | Action |
|---|---|
| No project for this request in `$PROJECTS/<repo>/` | Fresh creation. Run every step below. |
| A project exists and `project.json` has a `selection` | **Edit of the chosen film.** Keep that parent and its locks. One focused revision. Go to § 5. |
| A project exists, has batches, no selection | **Resume.** Re-present the latest complete review. If thumbnails are pending, finish § 5 without re-encoding completed films. |
| A project exists with no batches | Brief/storyboard survived an interruption. Continue from § 4. |
| The user asks only to render, check, storyboard, or open the editor | Do that one operation. |
| The user asks a question about an existing film | Answer it. Change nothing. |

Never delete or restart an existing project to get a cleaner run. Seal a new batch instead.

## Output mode

| Situation | Candidates |
|---|---|
| A new video | **one** focused video (`lucky`, authored directly in `film.mjs` + `edit/shot-plan.json`) |
| Explicit request for variants or alternatives | **four** materially different alternatives (`variants`, plans in `candidates/a.json`–`d.json`) |
| Any edit after a human has selected a film | **one** focused revision |

## Always

- **Never commit, push, branch, or open a PR**, and never touch the subject's application code or working tree.
- **Never print, copy, commit, or execute `.env`.** Load only the single credential needed into a child process.
- **Ask before choosing background music**, including in `default-auto`. A user-named track or explicit music
  request is approval. Otherwise narrate + place cohesive SFX without music until approved.
- Keep every presented alternative, sealed batch, storyboard, and decision. Renders rebuild from a sealed batch.
- A brand pack and theme are **references, not mandatory full-film skins**. Only an explicit user lock makes a
  creative choice mandatory.

## 1 · Setup

```bash
SKILL="<absolute directory containing the loaded SKILL.md>"
bash "$SKILL/scripts/setup.sh"  # prints NF, FIGCRAFT, PY, DOCS, KITS, PROJECTS, PROJECTS_SOURCE, CLOUD_ORG, CLOUD_URL
```

If `CLOUD_ORG` is printed, the user is signed into CleanTake Cloud (`video_project.py cloud status` / `sync`):
`init` inherits synced org brand kits automatically, `video_project.py narrate` routes through the org voice
proxy (no local `ELEVENLABS_API_KEY` needed), `storyboard push --cloud` publishes a shareable storyboard URL,
and `render --cloud` / `final --cloud` dispatch renders remotely. When logged out, everything runs 100% locally.

If `PROJECTS_SOURCE=default`, ask once (in guided mode) offering `~/Cleantake-projects` (recommended) or a
folder they name, then save it with `bash "$SKILL/scripts/setup.sh" --projects "<folder>"`. In `default-auto`,
use the default and mention where the film was written.

Needs Node 22+, Google Chrome/Chromium (`CHROME_PATH`), Python 3.12+, FFmpeg, and ffprobe. On macOS,
`setup.sh` also installs the headless, offline pinned **`figcraft-cli 0.19.0`** by default (no desktop app or
login required) and prints its path as `FIGCRAFT`. Storyboards automatically produce both the interactive
infinite-canvas HTML viewer (`storyboard/index.html`) and `storyboard.figcraft` when `figcraft-cli` is
present, and degrade cleanly to the infinite-canvas HTML viewer on platforms without it (`references/screens.md`).

## 2 · Intake

In guided `/cleantake`, inspect repository evidence first, then ask one focused round covering:
- **Length:** `30s · 1min · 2min · 3min` (target margin ±1/6, max ±15s; `references/video-types.md`).
- **Theme, voice, music, and visual direction:** skip anything already stated; keep music opt-in.
- **Call to action:** 2–3 concrete options with the real command or URL from the repository (`references/cta.md`).

Casting has three independent axes: speaker count, voice direction, and specific voices. Each is automatic or
user-locked. Tag automatic choices as AI, never human taste.

### Default-auto settings

Use these unless overridden. Continue without reviews between stages until the draft and thumbnail are ready.

| Setting | Default |
|---|---|
| Audience | Developers |
| Output | One focused video (`lucky`) |
| Type | Before-and-after / release update for a PR or release window; explainer for a product/repo |
| Length | About 45–60 seconds total, including opening and closing |
| Frame | Landscape 16:9, authored at **1920×1080** (`30 fps`); recorded/delivered in **4K** (`--scale 2` → `3840×2160`) |
| Theme | Light |
| Brand | Use a brand pack only when requested or named in the subject repo's `AGENTS.md`/`CLAUDE.md` (or authentic tokens lifted directly from the product's own CSS); thumbnail brand resolves separately (`references/thumbnail-brands.md`) |
| Language | English |
| Narration | One speaker via `node "$NF" narrate`: ElevenLabs `eleven_v3` (`sarah` default or repo-fit cast) with restrained emotional audio tags and built-in `--words` timestamps when `ELEVENLABS_API_KEY` is set; otherwise free local Kokoro (`--engine kokoro`, `af_heart`) |
| SFX | Cohesive SFX from Nanoframes' 111-FLAC library (`video_project.py sfx list\|search\|get`), one sonic world per film |
| Music | None until approved. When approved, score from Nanoframes' 48-track `music/manifest.json` **after** watching Rough 1 |
| Screens | Real product repo map → `storyboard/screens.json` → highest-fidelity captures/footage → `storyboard push` + `pull` (`references/screens.md`) |
| Call to action | **Try it** or **Update** from real README/AGENTS evidence (`references/cta.md`) |

## 3 · Evidence, Repo Mapping & Product Storyboard (`references/screens.md`)

1. **Read real repository evidence:** README, changelog/releases/PR diffs, routes/views, CSS design tokens,
   marks/fonts, and real entry points. Never read `.env` as evidence.
2. **Initialize the project:**
   ```bash
   PROJECT="$PROJECTS/$(basename "$(git rev-parse --show-toplevel)")/<video-slug>"
   $PY "$SKILL/scripts/video_project.py" init "$PROJECT" --brief "<brief>" --video-type product
   ```
   When given a reference film, measure it first:
   `$PY "$SKILL/scripts/video_project.py" reference "$PROJECT" <video> --note "<what to borrow>"`.
3. **Map product screens (`storyboard/screens.json`) & build real screens (`references/screens.md`):**
   - Map the 4–7 decisive screens from real routes/components/states in the subject repo into `storyboard/screens.json`.
   - Acquire screens using the highest-fidelity pathway for the subject's platform:
     - **Web app / site:** live Chromium capture (`@2x`) or faithful HTML screens built with the repo's real CSS tokens, fonts, and marks.
     - **macOS app:** live Retina/4K capture via `node "$NF" record --windows` / `--out assets/<clip>.mp4 --window <ID> --seconds N --fps 60` (`<img data-footage>`), or `kits/macos/` + `kits/extract-icons.mjs macos`.
     - **iOS app:** iPhone Mirroring / Xcode Simulator recording → `<img data-footage>`, or `kits/ios/` + `kits/extract-icons.mjs ios`.
     - **CLI / library / PR diff:** real terminal outputs + Shiki code beats (`scripts/code_block.mjs`).
   - Build the interactive infinite-canvas storyboard (`storyboard/index.html`) and copy screen assets into
     `assets/screens/` with **zero FigCraft binary required** (pass `--figcraft` only if the user explicitly
     wants an editable `.figcraft` file and has `figcraft-cli` installed):
     ```bash
     $PY "$SKILL/scripts/video_project.py" storyboard push "$PROJECT/storyboard"
     $PY "$SKILL/scripts/video_project.py" storyboard pull "$PROJECT/storyboard/storyboard.json" --out "$PROJECT/assets/screens"
     ```
   - **Guided `/cleantake` checkpoint:** Present `storyboard/index.html` (or `/projects/<id>/storyboard` in
     `clean_video_editor`) so the user can pan/zoom and select/exclude screens before pulling and animating.
   - **Automatic `/cleantake default-auto`:** Run `push` → `pull` autonomously and keep `storyboard/index.html`
     and `storyboard/screens.json` in the project folder for later revisions.

## 4 · Concept Pitch, Visual-First Script & Copy Gate

Develop one clear concept (four materially different concepts only in `--mode variants`) in `metadata/concepts.json`:
- **4-line Concept Pitch:** *Tension* (1 visceral sentence), *Single core idea* (never a feature list),
  *Signature visual transformation* (proves the idea muted), and *Cut list* (features deliberately omitted).
- **Visual-first 4-beat arc:** (1) *Hook & 3s Opening Index* (`references/opening.md`), (2) *The Turn* (smooth
  push-in onto the real UI moment that resolves tension), (3) *The Proof* (cause → contact → live state change
  across mapped product screens), (4) *Payoff & CTA Hold* (clean 2s end-card hold with real command/URL).
- **Hard spoken word budget:** ≤ **2.0 words/sec** (60–95 words for a 35–50s film) so motion, pauses, and SFX
  have breathing room. Never narrate what the animation already makes obvious.
- **Silent-Watch Gate:** Read only the visual actions; if the story fails muted, redesign before synthesizing voice.
- **Honest read:** Shorten setup, bring the payoff early, record shots and CTA (`references/cta.md`).

Copy-check **every** visible on-screen string and spoken line before authoring:

```bash
$PY "$SKILL/scripts/check_copy.py" "$PROJECT/metadata/copy.json" "$PROJECT/media/narration/lines.txt"
```

Use `--allow word,word` to preserve factual identifiers and quoted code.

## 5 · Author, Preview, Narrate, Score, Render & Thumbnail

**Read `references/anti-patterns.md` and `references/engine.md` first.**

1. **Synthesize expressive narration + word timings (`references/voice.md`):**
   Use `$PY "$SKILL/scripts/video_project.py" narrate <beat.txt> --out <beat.wav> --words <beat.words.json>`
   (auto-routes through CleanTake Cloud's org voice proxy when logged in, or local ElevenLabs `eleven_v3` /
   Kokoro `--engine kokoro` when logged out) and import every beat into `edit/speech.json` with
   `node "$NF" speech <wav> --dir "$PROJECT" --words <words.json>`. Enable clean sentence captions in
   `edit/speech-cues.json` (`{"captions":true}`).
2. **Author HTML scenes + named poses first, motion second:**
   - Size each scene in `edit/shot-plan.json` (integer frames at `30 fps`) to the real narration duration +
     breathing room. Authored canvas defaults to `[1920, 1080]`.
   - Author sandboxed `scenes/*.html` (no inline `<script>`, no `<canvas>` inside scenes, no GSAP, no CSS
     wall-clock animations). Declare named `poses` (`body[data-pose="..."]`) and include the bottom-edge
     elapsed progress bar filling left to right (`references/opening.md`).
   - Add seekable external motion modules (`scenes/*-motion.js`) using `connectPoses`, `handoff2D`,
     `/engine/effects.css` (`.nf-wipe`, `.nf-iris`, `.nf-push`, `.nf-focus`), and `page/motion.js`
     (`cameraTransform`, `spring`, `pointerArc`, `tapPulse`, `maskReveal`). Avoid slide-deck monotony and verify
     zooms never clip readable UI text.
3. **Preview boards and motion before sealing:**
   ```bash
   $PY "$SKILL/scripts/video_project.py" preview "$PROJECT" --candidate a --at 0,2.5,14
   ```
   Inspect `out/preview/a/boards/sheet.png` (static poses) and `out/preview/a/sample/sheet.png` (motion frames).
   In guided `/cleantake`, show the pose board sheet before finalizing motion.
4. **Rough 1 (picture + voice) → optional Score-to-Picture Music → Cohesive SFX (`references/sound.md`):**
   - Seal and render Rough 1 (picture + voice) or inspect sampled frames silently first.
   - Search and fetch cohesive SFX from the 111-FLAC + CC0 library:
     ```bash
     $PY "$SKILL/scripts/video_project.py" sfx search "soft click" --limit 5
     $PY "$SKILL/scripts/video_project.py" sfx get mac-click --out "$PROJECT/assets/sfx/mac-click.flac"
     ```
     Place hits at `at = event_frame - round(hit * fps)`.
   - Only if the user approved background music, shortlist 2–3 tracks from Nanoframes' `music/manifest.json`
     matched on `visualFit`, `energy`, `voiceFit`, and `avoidFor` against the watched Rough 1 frames, record
     human approval (`decide --context music`), and place the music bed with a clean fade-out.
5. **Seal, render, review & post-render thumbnail pass:**
   ```bash
   BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" \
     --request "<the actual request>" --concepts "$PROJECT/metadata/concepts.json")
   $PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --quality draft
   ```
   `render` runs `nanoframes check`, `boards`, `rough` (or `render --scale 1`), and `review` (decoded MP4
   contact sheets + audio measurements). Watch the draft and inspect its review frames against
   `references/taste.md`.
   Compose `thumbnails/<c>/index.html` (`references/thumbnails.md`, `references/thumbnail-brands.md`) and run:
   ```bash
   $PY "$SKILL/scripts/video_project.py" thumbnail "$PROJECT" --batch "$BATCH" --candidate a \
     --reason "<payoff>" --at 4.0 18.5
   ```
   This captures a crisp JPG matching the rendered video, verifies it, packages it as frame 0 without altering
   video timing or audio, and completes `out/reviews/<batch>.html`.
6. **Show the film:** Copy the packaged MP4 to the clipboard (`copy_video.py`) and open with `studio`:
   ```bash
   $PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate a
   ```

## 6 · Decide, revise, deliver

Record real human feedback via `video_project.py decide`. For picture-unchanged technical revisions (sound,
music, metadata), seal with `--picture-unchanged-from <batch>` so `render` verifies frames via `nanoframes compare`.
For scene-only edits that do not change timing, use `seal --scope scene --scene-id <id>`.

Ask before final delivery encode. Render 4K (`--resolution landscape-4k` → `--scale 2` from 1080p → 3840×2160)
with automatic `nanoframes audit` and frame-0 thumbnail packaging:

```bash
$PY "$SKILL/scripts/video_project.py" final "$PROJECT" --resolution landscape-4k
$PY "$SKILL/scripts/copy_video.py" "<packaged MP4 path>"
```

## Docs by step

| Step | Read |
|---|---|
| 2 · Intake | `references/video-types.md`, `references/cta.md` |
| 3 · Evidence & Product Screens | `references/screens.md`, `references/cta.md`, `references/example-project/README.md` |
| 4 · Concepts & Motion Grammar | `references/motion-vocabulary.md`, `references/code-vocabulary.md`, `references/choreography.md` |
| 5 · Narration & Sound | `references/voice.md`, `references/sound.md`, `references/style.md` |
| 5 · Author | `references/anti-patterns.md` first; `references/engine.md`; `$DOCS/authoring.md`; `$DOCS/html-scenes.md`; `references/motion.md`, `references/opening.md` |
| 5 · Review & Thumbnail | `references/taste.md`, `references/thumbnails.md`, `references/thumbnail-brands.md`, `references/render-performance.md` |
| 6 · Decide, revise, deliver | `references/video-projects.md` |
