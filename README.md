<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo-light.png" alt="cleantake" width="360">
  </picture>
</p>

<p align="center">
  A video about your project, made from your project. One focused video. Variations on request.
</p>

## Local clean_video editor

The repository contains the **CleanTake** plugin and **clean_video**, the local video editor with **Clippy** as its editing agent. They use the same pinned HyperFrames 0.9.23 runtime and work on the same project sources.

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5292/projects`.

Use the header breadcrumbs to browse project folders, switch videos, or select a scene. Select an element, annotate a frame, and talk to Clippy in the right-hand panel. Drag timeline clips between lanes or trim their edges; edits update the shared sources and retain checkpoints. During a run the shared project is locked against competing edits, while playback and chat remain available. Valid edits appear live; completed edits are checkpointed. History supports comparison and restore. Exports can be downloaded or copied as an actual video file to the macOS clipboard.

Tag `@clippy` in chat, use `@` for scenes, layers, transcript quotes and versions, and `/` for actions and saved workflows.

Clippy chat uses the installed Codex CLI and its existing login (`codex login status`); set `CLEAN_VIDEO_AGENT=claude` to use the Claude Code CLI instead. No model API key is copied into clean_video. Voice notes use the local FFmpeg/Whisper installation. The app listens on 127.0.0.1 only and has no authentication.

To open an existing composition without copying its source into another working project:

```sh
npm run clean_video -- open /absolute/path/to/project
npm run clean_video -- capabilities
npm run clean_video -- context <project-id>
```

The project must be inside the films folder chosen at setup (`~/Cleantake-projects` by default). `CLEAN_VIDEO_URL` overrides the default editor URL for the CLI.

## What it does

Install it once, open any repository, and run `/cleantake`. It reads the real code and the working-tree diff,
asks for whatever you did not already say, and makes **one focused video** with a matching thumbnail.
Ask explicitly for **variants** or **alternatives** to get four materially different videos to compare.
Revisions stay focused on your chosen film unless you ask for variants again.

You do not need to write HTML, know the renderer, or install a video toolchain by hand.

| Question | Options |
|---|---|
| Output | One video by default · Four alternatives only when explicitly requested |
| Theme | Light · Dark · Mixed · Your product's own colours |
| Type | Explainer · Before and after · Launch teaser · Feature walkthrough · Social short (9:16) |
| Length | 30s · 1min · 2min · 3min · Type a custom duration |
| Voice | None · ElevenLabs · Your own recording |

`/cleantake` asks what kind of video you want. It skips questions you have already answered.

`/cleantake default-auto` starts with [these settings](plugin/skills/cleantake/SKILL.md#default-auto-settings): one minute,
landscape, light theme, English, Darian’s male voice from ElevenLabs, and no music. It works until the draft is ready for review.
For PRs, it shows what changed. For products, it explains how they work.
Every film ends with one call to action. `/cleantake` proposes two or three, each with the real command or URL
from your repository; `default-auto` shows how to try the product (its URL, package, or command).
You can change any setting in the request, such as `/cleantake default-auto 30s no voice`.

`/cleantake` asks you to review each stage; `default-auto` brings back a finished draft.
Edits keep your previous choices unless you ask to change them. You still approve the final export.
Files are named after the repository, video type, and subject, such as
`cleantake-pr-diff-progress-modes-and-clipboard.mp4`. On macOS, the video is copied to your clipboard,
ready to paste into another app, and the draft opens in the local clean_video editor when it is running. Inspect
its layers, select an element, and describe a change to Clippy.

```
/cleantake
/cleantake default-auto
/cleantake default-auto 30s before and after of PR #42
/cleantake dark explainer
/cleantake --brand notion before and after of this refactor
/cleantake default-auto --brand remotely light teaser no voice
/cleantake vertical short with elevenlabs, in Spanish
/cleantake variants
make a 60 second video explaining this project to a new teammate
edit the one I picked, keep the rest of its direction
```

## How a film gets made

The first three seconds show the title and a quick index. A visible, number-free elapsed-time progress bar sits flush
with the video's bottom edge; Remotely uses purple. Both follow the authored timeline.

| Stage | You see | You can change |
|---|---|---|
| 1. Brief and concepts | the evidence it found, your locks, the ideas | points, approaches, constraints |
| 2. Storyboards and casting | beats, words, scripts, voice samples | speaker count, direction, any voice |
| 3. Stills and honest read | frames, payoff timing, reading time | layout, emphasis, pacing |
| 4. Review | your video and thumbnail; requested alternatives side by side | approve, revise, or choose between requested alternatives |
| 5. Final | a delivery-quality export of the one you chose | |

Music always needs your say-so, including in `default-auto`. Nothing is ever committed, pushed, uploaded, or turned
into a PR.

## Where the videos live

Each video is a folder in your films folder, **`~/Cleantake-projects/<repo>/<video-slug>/`** by default, visible
in Finder and grouped by the repository it is about. cleantake writes nothing into your repository. `/cleantake`
asks where to keep films the first time, or choose yourself with `setup.sh --projects <folder>`;
`CLEANTAKE_PROJECTS` overrides the saved choice for one shell. Each film also gets a `.gitignore` that keeps what you cannot regenerate and drops what you can, in case
you put the projects folder under version control.

| Tracked | Ignored |
|---|---|
| the authored film, styles, metadata | renders in `out/` |
| every sealed batch and every decision | derived 48 kHz WAVs |
| provider narration, which costs money | fonts and GSAP, copied on init |
| captured screens and proof media | `node_modules/`, one engine install serves all |

A one-minute film with four alternatives lands around 2 MB tracked. Full layout and rationale:
[`references/example-project/`](plugin/skills/cleantake/references/example-project/README.md).

## No hype

Every on-screen word and every narration line goes through a checker before a single frame renders.

```
$ python3 scripts/check_copy.py copy.json
FAIL  copy.json#0   hype 'introducing'   "Introducing Acme 🚀"
FAIL  copy.json#0   emoji                "Introducing Acme 🚀"
FAIL  copy.json#1   hype 'unlock'        "Unlock your workflow!"
FAIL  copy.json#1   exclamation mark     "Unlock your workflow!"
copy: FAIL — 4 fail, 0 warn
```

"Sync your notes in 2 seconds" passes. English and Spanish.

## GitHub App prototype

The separate [GitHub App](github-app/README.md) queues a one-minute PR video on Jan's Mac and posts a
seven-day private viewing link as `cleantake-pr[bot]`. The pilot is limited to this repository: light theme,
Jan narration, and no music. The [local control page](http://127.0.0.1:8790) connects ChatGPT through
Codex. See [operations](github-app/operations.md) for setup and recovery. The `/cleantake` plugin is unchanged.

## Install

cleantake is a Claude Code plugin. In any repository:

```
/plugin install cleantake --marketplace remotely-works/cleantake
```

On Claude Code before 2.1.275, add the marketplace first:

```
/plugin marketplace add remotely-works/cleantake
/plugin install cleantake@cleantake
```

Then run setup once. Ask Claude to run it, or find the installed path with `/plugin` and run:

```bash
bash <plugin-root>/skills/cleantake/scripts/setup.sh                          # films in ~/Cleantake-projects
bash <plugin-root>/skills/cleantake/scripts/setup.sh --projects ~/Movies/Films # or a folder you choose
```

The choice is saved in `~/.config/cleantake/config.json` and shared with the clean_video editor. Avoid temporary
folders, which macOS empties.

Tested on macOS. Needs Python 3.12+, Node 22+, npm, FFmpeg and ffprobe (`brew install ffmpeg node python`). Setup installs the
pinned engine beside the skill and a Python environment in `~/.cache/cleantake`. The repository is private to
the Remotely org, so you need access and a signed-in `gh` or git credentials.

For narration, put your own key in your shell or the project `.env`. cleantake never asks for it in chat,
prints it, copies it, or executes `.env`.

```bash
export ELEVENLABS_API_KEY=...
python3 scripts/tts_elevenlabs.py voices --category educational
python3 scripts/tts_elevenlabs.py voices --gender female --accent american --json
```

The [voice catalog](plugin/skills/cleantake/references/elevenlabs-voices.json) is local and needs no key to browse. It covers
conversational, narration, character, social, educational and advertisement styles, with male and female
choices and marked-not-guessed accents. Legacy default voices expire on December 31, 2026 and only work for
accounts created before March 2026; the catalog lists current replacements. Audition before generating a full
script. The [voice guide](plugin/skills/cleantake/references/voice.md) covers multi-speaker casting.

## Brands

The default look is plain and borrows no one's identity. Three packs ship, and a pack replaces the palette,
type, and assets without touching the workflow:

| Pack | Look |
|---|---|
| [`hindsight`](plugin/skills/cleantake/assets/brands/hindsight/README.md) | hindsight: warm off-white, one inset card, JetBrains Mono, violet for agent work |
| [`notion`](plugin/skills/cleantake/assets/brands/notion/README.md) | calm document: white page, hairline rules, one blue |
| [`remotely`](plugin/skills/cleantake/assets/brands/remotely/README.md) | Remotely: Roobert SemiBold, neutral white or black |

```bash
$PY scripts/brand.py --brand notion --theme light --out ~/Cleantake-projects/my-repo/my-film
$PY scripts/brand.py --brand-dir /path/to/my-brand --theme dark --out ~/Cleantake-projects/my-repo/my-film
```

The first video that uses a bundled pack copies it into `~/Cleantake-projects/<repo>/templates/<pack>/`, beside that
repository's films.
From then on CleanTake, its thumbnails, and the clean_video Brief panel all read that one copy, so edit it there.
To make a new one, copy a pack into that `templates/` folder under a new name and replace its looks, CSS, and assets.
A brand pack is a starting reference, not a skin applied to every frame.

## What's inside

```
.claude-plugin/             plugin and marketplace manifests
commands/cleantake.md       the /cleantake command
plugin/skills/cleantake/
  SKILL.md                  the workflow
  scripts/                  setup, project CLI, copy checker, brand, narration
  references/               style, production, video types, voice, anti-patterns
  references/example-project/  the shape a video takes in your repo
  assets/                   template, looks, fonts, brand packs
```

`references/anti-patterns.md` is worth reading even if you never edit the skill. Every row is a real
production failure and the correction that worked, including several that passed every automated check.

## Credits

Rendered by [Hyperframes](https://github.com/heygen-com/hyperframes), Apache-2.0, whose documentation skills
ship inside the pinned package and are read from there. An earlier version of this workflow used
[onetake](https://github.com/feitangyuan/onetake), which is no longer a dependency.

cleantake's own files are MIT. Inter and Geist Mono are SIL OFL 1.1. Remotely's brand assets and Roobert are
licensed separately for the team's internal use, not under MIT or OFL. GSAP carries its bundled distribution
licence.
