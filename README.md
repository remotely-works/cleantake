<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo-light.png" alt="cleantake" width="360">
  </picture>
</p>

<p align="center">
  A video about your project, made from your project. One focused video. Variations on request.
</p>

## Install

CleanTake supports **Claude Code, Codex, and Pi**. Its shared [Agent Skills](https://agentskills.io/specification)
provide setup and the video workflow. A deterministic factory adds each harness's native packaging.
Setup includes the local editor; the video skill can also run on its own. See [formats and compatibility](#formats-and-compatibility) for the shared convention
and verification limits.

### Let your agent set it up

Paste this into the agent you use:

```text
Set up CleanTake and its editor for this agent from https://github.com/remotely-works/cleantake.
```

**For the agent:** read [`cleantake-setup`](plugin/skills/cleantake-setup/SKILL.md) and follow it.
It discovers the target agent and existing installation, runs CleanTake's own setup, and reports readiness.
Setup includes both the skill and editor and does not make a video.
The same setup skill can check or repair an installed copy. Use the steps below for manual installation.

### Before you start

- Access to this private Remotely repository and working Git credentials.
- A signed-in Claude Code, Codex, or Pi installation.
- Node 22+, npm, Python 3.12+, FFmpeg, and ffprobe. On macOS: `brew install ffmpeg node python`.

Tested on macOS. Setup installs the pinned Hyperframes engine beside the skill and an isolated Python
environment in `~/.cache/cleantake`. You do not need an ElevenLabs key: without one, narration uses the free
local Kokoro voice.

### Build the native packages

From a checkout of this repository:

```bash
git clone https://github.com/remotely-works/cleantake.git
cd cleantake
npm run build:plugins
```

If you already have a checkout, use it instead. The factory needs only Node and Git, not a workspace
`npm install`. It writes `dist/claude/`, `dist/codex/`, and `dist/pi/`. Choose one native install below.
Replace `/absolute/path/to/cleantake` with your checkout's path. Keep the checkout in a permanent folder;
Pi loads its local package in place. Do not install multiple copies into the same harness.

### Claude Code

In your terminal:

```bash
claude plugin marketplace add /absolute/path/to/cleantake/dist/claude
claude plugin install cleantake@cleantake
```

Restart Claude Code, open the repository you want to make a film about, and run:

```text
/cleantake default-auto 30s no voice
```

The existing GitHub marketplace route remains supported. Instead of the local marketplace above, run
these commands inside Claude Code:

```text
/plugin marketplace add remotely-works/cleantake
/plugin install cleantake@cleantake
```

### Codex

In your terminal:

```bash
codex plugin marketplace add /absolute/path/to/cleantake/dist/codex
codex plugin add cleantake@cleantake
```

Start a new Codex session in the repository you want to explain. Select CleanTake with `$` or `/skills`,
then send:

```text
$cleantake:cleantake default-auto 30s no voice
```

Codex registers the native plugin's skill as `cleantake:cleantake`. Setup needs permission to download pinned
dependencies; rendering needs permission to launch headless Chrome. A restricted Codex sandbox can block
both. If it reports `ENOTFOUND` or Chrome closes with `SIGTRAP`, ask for the required network or browser
permission, or run the printed setup/render command in an approved host terminal. Do not disable sandboxing
as a blanket fix.

### Pi

In your terminal:

```bash
pi install /absolute/path/to/cleantake/dist/pi
```

Start Pi in the repository you want to explain, or use `/reload` in an existing session, then run:

```text
/skill:cleantake default-auto 30s no voice
```

The generated Pi package exposes the video skill and `cleantake-setup`. It does not bundle the editor or an extension.

### First-run setup

CleanTake runs its bundled `setup.sh` when needed. To choose the films folder before the first draft, ask
your agent: **“Use the cleantake skill, run setup, and save my films in `~/Cleantake-projects`.”**

With `default-auto`, it uses that default folder without asking. Otherwise it asks you to choose once.
The saved choice lives in `~/.config/cleantake/config.json` and is shared with the local editor.
Avoid temporary folders, which macOS empties. A new folder choice does not move existing films.

The first command above makes one 30-second draft with a matching thumbnail and no paid narration or music.
Films go to `~/Cleantake-projects/<repo>/<video-slug>/` by default. CleanTake asks before final export.

### Updates and recovery

For a local build: pull the latest source and run `npm run build:plugins`. Then refresh the installed copy:

```bash
# Claude Code
claude plugin uninstall cleantake@cleantake
claude plugin install cleantake@cleantake

# Codex
codex plugin remove cleantake@cleantake
codex plugin add cleantake@cleantake
```

Restart Claude Code or Codex after reinstalling. Pi loads the rebuilt local package on `/reload`.
Do not mix a local marketplace and a GitHub marketplace with the same `cleantake` name.

For the existing GitHub-based Claude installation:

```bash
claude plugin marketplace update cleantake
claude plugin update cleantake@cleantake
```

Then restart Claude Code. If a skill is missing, check `codex plugin list`, Claude's `/plugin`, or `pi list`.
If setup reports a missing tool, install that tool and retry. Never paste credentials into agent chat.

The local packages are build outputs, not published releases. Their install does not require uploading a
package or running the editor. The GitHub Claude route receives these changes only after they are pushed.

## What it does

Install it once, open any repository, and invoke CleanTake. The examples below use Claude's `/cleantake`;
use `$cleantake:cleantake` in Codex or `/skill:cleantake` in Pi with the same arguments.
It reads the real code and the working-tree diff,
asks for whatever you did not already say, and makes **one focused video** with a matching thumbnail.
Ask explicitly for **variants** or **alternatives** to get four materially different videos to compare.
Revisions stay focused on your chosen film unless you ask for variants again.

You do not need to write HTML or know the renderer. Install the system requirements above; setup handles
the pinned engine and Python packages.

| Question | Options |
|---|---|
| Output | One video by default · Four alternatives only when explicitly requested |
| Theme | Light · Dark · Mixed · Your product's own colours |
| Type | Explainer · Before and after · Launch teaser · Feature walkthrough · Social short (9:16) |
| Length | 30s · 1min · 2min · 3min · Type a custom duration |
| Voice | None · ElevenLabs · Kokoro (free, local) · Your own recording |

`/cleantake` asks what kind of video you want. It skips questions you have already answered.

`/cleantake default-auto` starts with [these settings](plugin/skills/cleantake/SKILL.md#default-auto-settings): one minute,
landscape, light theme, English, Darian’s male voice from ElevenLabs (or the free local Kokoro voice `af_heart`
when no ElevenLabs key is set), and no music. It works until the draft is ready for review.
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

## Optional narration

ElevenLabs narration uses your own account and can cost money. Set `ELEVENLABS_API_KEY` in the shell before
starting your agent, or put it in the subject project's `.env`. CleanTake never asks for it in chat, prints
it, copies it, or executes `.env`. Without a key, narration uses Kokoro through the pinned Hyperframes engine's
`tts` command: free, local, and keyless (`tts_kokoro.py`; the first run downloads a 340 MB model).
`no voice` needs no narration at all.

Ask your agent to list educational voices, or female American voices, with the skill's bundled
`tts_elevenlabs.py voices` command. It uses the Python environment printed by setup; you do not need to find
the installed script or change your working directory.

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

## clean_video editor

The local editor shows the same film sources with a timeline, layers, comments, history, and **Clippy** as
its editing agent. It uses the same pinned Hyperframes 0.9.23 runtime. From the repository checkout:

```bash
npm ci --workspace clean-video-editor --include-workspace-root=false --ignore-scripts --no-audit --no-fund
npm run dev
```

Open `http://127.0.0.1:5292/projects`. Select an element, annotate a frame, or talk to Clippy. Drag clips or trim
their edges; edits update shared sources and retain checkpoints. Tag `@clippy`, use `@` for scenes, layers,
transcript quotes and versions, and `/` for actions. The header breadcrumbs switch folders, videos, and scenes.
During agent work the project is locked against competing edits; playback, steering, and cancel remain available.
History supports comparison and restore. Exported video files can be downloaded or copied to the macOS clipboard.

Clippy uses the installed Codex CLI and its existing login (`codex login status`); set
`CLEAN_VIDEO_AGENT=claude` to use Claude Code instead. No model API key is copied into the editor. Voice notes
use local FFmpeg/Whisper. The editor listens on 127.0.0.1 only and has no authentication.

To open an existing project without copying it:

```bash
npm run clean_video -- open /absolute/path/to/project
npm run clean_video -- capabilities
npm run clean_video -- context <project-id>
```

The project must be inside the films folder chosen at setup. `CLEAN_VIDEO_URL` overrides the editor URL.

## What's inside

```text
plugin/
  manifest.json                       one source for package identity and version
  skills/cleantake/                    one shared skill, unchanged in every output
    SKILL.md                          workflow and entry points
    scripts/                          setup, project CLI, copy checker, brand, narration
    references/                       production guidance and example project
    assets/                           starter, fonts, brand packs
    package.json, package-lock.json   pinned rendering dependencies
  CONTRACT.md                         boundary for the local editor
  commands/cleantake.md                thin Claude command
  .claude-plugin/plugin.json          generated Claude adapter
  .codex-plugin/plugin.json           generated Codex adapter
scripts/build-plugins.mjs              deterministic factory; no build dependencies
.claude-plugin/marketplace.json        generated Claude catalog → ./plugin
.agents/plugins/marketplace.json       generated Codex catalog → ./plugin
dist/                                 generated packages; ignored by Git
  claude/                             Claude marketplace and plugin
  codex/                              Codex marketplace and plugin
  pi/                                 standalone Pi package
```

### Formats and compatibility

The shared skill follows the [Agent Skills directory and metadata format](https://agentskills.io/specification):
`SKILL.md` has YAML frontmatter with `name` and `description`; `scripts/`, `references/`, and `assets/` hold
supporting resources. Instructions resolve resources from the loaded skill directory, not a Claude-specific
environment variable.

| Layer | Format or convention |
|---|---|
| Shared workflow | Agent Skills: `SKILL.md` and supporting resource folders |
| Shared tools | Local Python, Node, and shell commands, documented by the skill |
| Rendering dependencies | npm manifest and lockfile, installed by the bundled setup script |
| Native packages | Claude Code plugin, Codex plugin, and Pi package manifests generated by the factory |
| Factory metadata | CleanTake-specific `plugin/manifest.json`; not a cross-harness standard |

The tools are bundled command-line scripts, **not MCP servers or registered MCP tools**. Agent Skills
supports scripts but does not standardize their command arguments or output schemas. Each harness must
permit the scripts, dependency downloads, and browser processes needed for rendering.

[Vercel's `skills` CLI](https://github.com/vercel-labs/skills) is an installer for Agent Skills, not a separate
skill format. Its installation route has **not been verified for CleanTake**. Use the native installation
steps above; there is no tested `npx skills add` command in this README.

Verification so far covers native installation for all three harnesses, Codex and Pi skill discovery, the
existing standalone film pipeline, and real previews from the installed packages. The restricted Codex
child passed discovery and project creation but could not launch Chrome; its installed package rendered
successfully from the host. This does not prove rendering inside that restricted sandbox.

The Agent Skills reference validator has **not yet been run**. Native loading is not a formal specification
check. Reference validation and Vercel installer discovery remain separate checks before advertising that
install route as supported.

### Build and validate

```bash
npm run build:plugins                       # all three; also refresh repository adapters
npm run build:plugins -- --target codex      # replace only dist/codex; refresh adapters
npm run check:plugins                       # fail if repository adapters are stale
claude plugin validate . --strict
claude plugin validate plugin --strict
npm run test:standalone
```

Edit `plugin/manifest.json`, not the generated manifests. Shared skill files are copied byte for byte from
the Git checkout's tracked and non-ignored source files. The factory excludes installed dependencies and
rejects secret/cache files. Each target contains its own contract and license, but no editor, GitHub App,
or workspace dependencies. Builds do not fetch dependencies or add timestamps.

The adapters handle discovery and packaging only; the workflow is not rewritten for each harness. The
Codex package uses `.codex-plugin/plugin.json`, supported by the verified Codex CLI. Native install checks
use disposable settings so they do not change the developer's configured plugins.

`references/anti-patterns.md` is worth reading even if you never edit the skill. Every row is a real
production failure and the correction that worked, including several that passed every automated check.

## Credits

Rendered by [Hyperframes](https://github.com/heygen-com/hyperframes), Apache-2.0, whose documentation skills
ship inside the pinned package and are read from there. An earlier version of this workflow used
[onetake](https://github.com/feitangyuan/onetake), which is no longer a dependency.

cleantake's own files are MIT. Inter and Geist Mono are SIL OFL 1.1. Remotely's brand assets and Roobert are
licensed separately for the team's internal use, not under MIT or OFL. GSAP carries its bundled distribution
licence.
