# Using Nanoframes

CleanTake owns the brief, repository evidence, product screen mapping, casting, sealed batches, thumbnails,
and decisions. **Nanoframes** owns the shared clock, HTML scene drawing, named poses, seekable motion,
FigCraft storyboards, Retina/4K screen recording, narration/word alignment, SFX search, audio mixing, rendering,
review decoding, and export audit. Run engine commands with `node "$NF" <command>` (from `setup.sh`) or
through `video_project.py`.

Read the engine's own docs (`$DOCS` from `setup.sh`) before authoring an unfamiliar pattern:

| Engine doc | Use it for |
|---|---|
| `$DOCS/authoring.md` | Three clocks (global, scene-local, source footage), integer frames, `at`/`after`/`overlap`, explicit audio mixing |
| `$DOCS/html-scenes.md` | Sandboxed HTML scenes, named `poses`, `connectPoses`, `handoff2D`, `/engine/effects.css`, `<img data-footage>` |
| `$DOCS/workflow.md` | `check`, `inspect`, `still`, `boards`, `sample`, `rough`, `render`, `review`, `audit`, `compare`, `study`/`teardown` |
| `$DOCS/voice.md` | ElevenLabs `eleven_v3` emotional audio tags, curated voice cast, built-in `--words` alignment, Kokoro fallback |
| `$DOCS/music.md` | 48-track instrumental library (`music/manifest.json`), 4-axis Rough 1 score-to-picture workflow |
| `$DOCS/sound.md` | 111 mastered 48 kHz lossless FLACs (`sfx/manifest.json`) + `nanoframes sfx list\|search\|get` |
| `$DOCS/ios-kit.md` & `$DOCS/macos-kit.md` | Liquid Glass UI kits (`$KITS/ios/`, `$KITS/macos/`), `extract-icons.mjs`, `nanoframes record`, FigCraft round-trip |

## Project layout

```
$PROJECT/
  film.mjs                 # exports edit/shot-plan.json
  edit/
    shot-plan.json         # authoritative timeline: size, fps, scenes[], audio[]
    speech.json            # word-aligned narration tracks (from `nanoframes speech`)
    speech-cues.json       # { "captions": true, "cutaways": [...] }
  scenes/
    *.html                 # sandboxed HTML pictures (no inline <script>, no <canvas>)
    *-motion.js            # optional external seekable motion modules
  page/
    styles.css             # shared CSS, typography, .time-left-track, .nf-caption
    motion.js              # copied from $KITS/motion.js (spring, cameraTransform, pointerArc, tapPulse, maskReveal)
  storyboard/
    screens.json           # mapped product repo screens
    captures/*.png         # @2x screen captures
    storyboard.figcraft    # editable native FigCraft board
    storyboard.json        # node ID mapping for pull
  assets/
    screens/               # pulled @2x/SVG screens used by scenes
    sfx/                   # copied FLAC effects
    music/                 # approved music bed (only after human approval)
  thumbnails/<c>/index.html
```

In `lucky` mode (default), edit `edit/shot-plan.json` directly. In `variants` mode, store candidate plans in
`candidates/a.json`–`d.json`; `preview`, `render`, and `final` promote the chosen candidate plan automatically.

## By step

| CleanTake step | Command | Purpose |
|---|---|---|
| Repo screens | `video_project.py storyboard push\|pull\|kit` | Build native `.figcraft` storyboards, export `@2x`/SVG screens, search UI kits |
| Mac capture | `node "$NF" record --windows` / `--out assets/demo.mp4 --window ID --seconds N --fps 60` | Native Retina/4K CFR capture preserved up to 4K via `<img data-footage>` |
| Code scenes | `node "$SKILL/scripts/code_block.mjs" ...` | Fill code blocks with pinned Shiki syntax tokens |
| Narration | `node "$NF" narrate lines.txt --out ... --voice sarah --words ...` | ElevenLabs `eleven_v3` narration + clean word timestamps (Kokoro fallback) |
| Alignment | `node "$NF" speech media/narration/beat.wav --dir "$PROJECT" --words ...` | Write word timings into `edit/speech.json` for `.nf-caption` and cutaways |
| SFX library | `video_project.py sfx list\|search\|get` | Search 111 bundled FLACs + live CC0 Openverse/Freesound and fetch into `assets/sfx/` |
| Fast check | `video_project.py preview "$PROJECT" --candidate a --at 0,2.5,14` | Runs `check --json`, `boards`, and `sample` without sealing |
| Draft render | `video_project.py render "$PROJECT" --batch "$BATCH" --quality draft` | Runs `check`, `boards`, `rough`, and `review` (decoded sheets + audio metrics) |
| Picture lock | `video_project.py seal ... --picture-unchanged-from <batch>` | Runs `nanoframes compare` on render to verify sound-only edits kept pixels unchanged |
| Final 4K | `video_project.py final "$PROJECT" --resolution landscape-4k` | Renders `3840×2160` (`--scale 2` from 1080p), runs `nanoframes audit`, packages frame-0 thumbnail |
| Reference | `video_project.py reference "$PROJECT" ref.mp4 --note "..."` | Runs `nanoframes study` + `teardown shots\|audio` into `metadata/reference/` |

## Four built-in CSS treatments (`/engine/effects.css`)

Include `<link rel="stylesheet" href="/engine/effects.css">` inside scene HTML and animate variables or
computed properties via `connectPoses` or your motion module:

| Treatment | Class & custom properties | Animate |
|---|---|---|
| Directional reveal | `.nf-wipe`, `--covered: 100%` → `0%` | `clipPath` |
| Iris reveal | `.nf-iris`, `--radius: 0%` → `150%`, `--center` | `clipPath` |
| Push or track | `.nf-push`, `--x`, `--y`, `--scale`, `--origin` | `transform` |
| Focus and fade | `.nf-focus`, `--blur`, `--opacity` | `filter`, `opacity` |

## Boundaries

- Every scene is a local sandboxed `.html` file; **no inline `<script>`**, **no `<canvas>` painting inside
  scene docs**, **no wall-clock CSS animations**, **no autonomous `<video>`/`<audio>` playback**, **no GSAP**.
- Every motion module must derive state strictly from `{ frame, local, time }` (purely seekable).
- Always author at `1920×1080` (`30 fps`) by default; render crisp 4K masters (`3840×2160`) with `--scale 2`
  (`--resolution landscape-4k`) and record macOS screen demos at native Retina/4K resolution.
- Keep `DO_NOT_TRACK=1`. Never upload or publish films automatically.
