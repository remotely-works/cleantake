# Working on cleantake

This repo ships the shared CleanTake **skill** and **setup skill** as native Claude Code and Codex plugins and a Pi package,
the local clean_video editor in `clean_video_editor/`, a public SvelteKit site in `website/`, and a separate
GitHub App prototype in `github-app/`. The website and GitHub App have separate runtimes; neither ships in `/cleantake`.

```
scripts/build-plugins.mjs        deterministic packaging factory; standard library only
.claude-plugin/marketplace.json  generated Claude catalog; source ./plugin
.agents/plugins/marketplace.json generated Codex catalog; source ./plugin
plugin/                          shared source and generated repository adapters
  manifest.json                 canonical package identity and version; edit this one
  .claude-plugin/plugin.json     generated Claude manifest; never edit directly
  .codex-plugin/plugin.json      generated native Codex manifest; never edit directly
  CONTRACT.md                    what the editor and other tools may rely on
  commands/cleantake.md          the /cleantake slash command
  skills/cleantake/              the skill itself, self-contained
    SKILL.md  scripts/  references/  assets/  package.json  node_modules/
  skills/cleantake-setup/        setup and repair; reuses the video skill's bootstrap
clean_video_editor/              the local editor; depends on the plugin, never the reverse
website/                         public SvelteKit + TypeScript site; separate npm workspace and Worker
github-app/                      the PR video GitHub App prototype
dist/claude/ dist/codex/ dist/pi/ generated standalone native packages; ignored by Git
tests/standalone.mjs             proves a plugin-only install makes a film
.claude/                         repo-native: a pre-commit gate for working ON cleantake
```

`.claude/` never ships. It gates commits to this repo, the same way Hyperframes gates its own.
The plugin ships no hooks: cleantake's rules belong in SKILL.md and in the `.gitignore` that `init` writes,
not in a guard that is live in every session the user has.

## Setup

For work on multiple repo components, use `npm ci --ignore-scripts --no-audit --no-fund` at the root.
A workspace-scoped `npm ci`, including the source skill's bootstrap, can remove other workspaces' modules.
Workspace executables can live in `website/node_modules/.bin`, not only the root `.bin`.

`plugin/skills/cleantake-setup/SKILL.md` owns user installation and repair. Standard setup includes both the skill and editor.
The README points agents to it before first install; all native exports include it beside the video skill.
Reuse the existing `cleantake/scripts/setup.sh` for runtime checks. Keep website setup prompts to the goal,
repository URL, and included editor; do not copy setup procedures or generic agent policy into the prompt.

`npm run build:plugins` exports all native packages and refreshes the four small repository manifests.
`npm run build:plugins -- --target codex` replaces only that dist target. `npm run check:plugins` fails on
stale generated manifests. Builds need Node and Git, not workspace dependencies; never package `node_modules`.
Install local exports with `claude plugin marketplace add <checkout>/dist/claude`,
`codex plugin marketplace add <checkout>/dist/codex`, or `pi install <checkout>/dist/pi`.
Claude/Codex then install `cleantake@cleantake`. Their marketplace names collide with the GitHub catalog;
use one install route per harness. Pi loads the local directory in place, so keep it outside temporary storage.
Native entry points are `/cleantake`, `$cleantake:cleantake` (Codex's plugin-qualified skill), and
`/skill:cleantake`. Resolve skill resources from the loaded `SKILL.md`, never `CLAUDE_PLUGIN_ROOT` in shared code.
Codex sandbox checks can discover/init successfully but block npm networking or headless Chrome. Ask for
specific permissions or use an approved host terminal; never silently disable the sandbox.

`bash plugin/skills/cleantake/scripts/setup.sh` prints `NF`, `PY`, `DOCS`, `KITS`, `PROJECTS`, and `PROJECTS_SOURCE`. It installs the pinned `nanoframes` npm tree
inside the skill (or honors `NANOFRAMES_DIR` for local development) and a Python venv in `~/.cache/cleantake`. Needs Node 22+, Chrome/Chromium (`CHROME_PATH`), Python 3.12+, FFmpeg and ffprobe.
Paths inside the skill resolve from `scripts/`, two levels below the skill root, so `node_modules`,
`package.json`, and `assets/` all live in `plugin/skills/cleantake/`. Keep them together.

## Website

`website/` is the `@cleantake/website` npm workspace and deploys as Cloudflare Worker `cleantake-website`.
The public URLs are `https://cleantake.dev` and `https://cleantake-website.jan-carbonell.workers.dev`.
From the repository root, use `npm run dev:website` (5173), `npm run check:website`,
`npm run build:website`, and `npm run deploy:website`. After a build,
`npm --workspace @cleantake/website run preview` runs the actual Cloudflare worker locally on 4173.
SvelteKit 3 config lives in `website/vite.config.ts`; TypeScript extends `$app/tsconfig`, and `#lib/*`
uses package imports. Keep the editor and skill independent of this workspace.
The website follows [`docs/design-system.md`](docs/design-system.md), the Remotely Products Design System;
CleanTake is its reference example (theme, mark, lockup, landing). Read it before a website, brand, or logo change,
and follow it over older notes. The site self-hosts Roobert (titles), Inter (body and buttons), and IBM Plex Mono
(overlines); `#E4F222` appears only as the title underline, and buttons stay ink or light pills.
Keep colours inside authentic editor screenshots unchanged. How the site applies the system is in `website/README.md`.
The design system file is a read-only copy of the [source artifact](https://claude.ai/artifact/6FjXL1o5pMGBd7Rp63Zvwq?sk=Wki1H0pa9uQOEcLxhUMMpg#readme) (needs a claude.ai sign-in), taken 2026-11-26. Change the artifact, then copy it again; do not edit the copy.
`website/src/lib/installation.ts` owns the Claude Code, Codex, and Pi setup prompts. Copying a prompt
never installs software: the user pastes it into a local agent and approves setup there. Keep private
repository access and the editor's Codex/Claude Code-only Clippy support explicit. Use real editor
captures from isolated CleanTake-owned projects; image preparation is in `website/README.md`.
Deployment uses Wrangler's login, which is separate from the `cf` CLI login. The `cleantake.dev/*`
Worker route preserves the existing DNS records; do not replace it with a Custom Domain or delete DNS
records without approval. Setup, verification, and deployment notes are in [`website/README.md`](website/README.md).

## GitHub App

`github-app/` contains a Cloudflare Worker for `pull_request.opened` events. Setup, deployment,
registration, and recovery are in [`github-app/README.md`](github-app/README.md).
From `github-app/`, use `npm ci`, `npm run dev`, `npm run check`, and `npm run deploy`.
`npm run check` checks syntax and builds without deployment. The Worker uses GitHub App credentials,
not the local `gh` user's token. Keep keys and local `.dev.vars` files ignored.
The repository allowlist defaults to `remotely-works/cleantake`; never widen it or installation access
without approval. The Worker records and publishes jobs; each job runs in its own Cloudflare Container
(`Renderer`, `github-app/renderer.Dockerfile`), and the Worker stores videos in private R2.
No GitHub Action is involved. We pay for planning and narration through Worker secrets.
`npm run check` and `npm run deploy` build the renderer image with Docker; with no local disk room,
prefix them with `DOCKER_HOST=ssh://agentic-mac`. Hosted setup is in [`github-app/operations.md`](github-app/operations.md).
No PR video work runs on a Mac. Planning uses OpenRouter only
(`github-app/src/openrouter.mjs`, zero data retention); this app must never launch Codex or expose ChatGPT sign-in.
`npm run render-pr -- remotely-works/cleantake <pr-number>` produces a real 30-second draft and thumbnail
under `<films folder>/<repo>/` using the core project CLI. It retains paid narration and freezes sources normally.

## Two audiences, two rulebooks

This file governs **maintaining cleantake**. `SKILL.md` § Always governs **cleantake making a video in
someone else's repo**. The product rules are deliberately strict because the agent is a guest in a repo it
does not own. They are not rules for working here, and copying them into this file makes the package
unmaintainable. Keep them separate.

## Rules for working here

- **Committing is normal work.** This is our repo. Every PR merged into `main` bumps `version` in
  `plugin/manifest.json`: `0.N+1.0` for a major change, `0.X.N+1` for a minor one. Stay below `1.0.0`
  until a human decides otherwise. Then run `npm run build:plugins`, `npm run check:plugins`,
  `claude plugin validate . --strict`, and `claude plugin validate plugin --strict` before you do.
- **Never commit a secret.** `.env` stays untracked and out of the transcript. When a script needs a
  credential, load that one value into the child process.
- Changing a product rule means changing `SKILL.md`, not this file.

## Videos made in this repository

Every video about cleantake itself, including PR videos from the GitHub App, ends with an **Update** call to
action for existing users, following `plugin/skills/cleantake/references/cta.md`. cleantake is a Claude Code plugin,
not an npm package (`npm view cleantake` is a 404), so the commands are:

```
claude plugin marketplace update cleantake
claude plugin update cleantake@cleantake
```

Then restart Claude Code. Show both lines on the end card and record them as the candidate's `cta`, with
`kind: update` and `evidence: AGENTS.md § Videos made in this repository`. For a film aimed at people who
have never installed cleantake, propose **Try it** with the install command from `README.md` § Install instead.
This rule is for this repository only; videos made with cleantake in other repositories use `cta.md`'s defaults.

## Vocabulary

| Term        | Meaning                                                                    |
| ----------- | -------------------------------------------------------------------------- |
| Subject     | the product the film explains                                              |
| Concept     | the visual idea connecting the beats                                       |
| Candidate   | one complete playable alternative, `a`-`d`                                 |
| Batch       | a frozen set of candidates for one request                                 |
| Output mode | `variants` (four) or `lucky` (one)                                         |
| Decision    | a recorded response, tagged human, ai, or test                             |
| Selection   | the decision naming the parent of the next revision                        |
| Cast        | speakers mapped to voices; count, direction, and voices lock independently |

New creations default to one video (`lucky`). Use `variants` only when alternatives are explicitly requested.
After a human selects a film, edits default to one focused revision unless variants are asked for. Only actual human responses are human
preferences; automatic choices are recorded with `--actor-kind ai`.

## Engine notes

The renderer is **Nanoframes** (`github:jcllobet/nanoframes`, MIT, pinned by commit SHA). Its docs and kits
ship inside the pinned package; `setup.sh` prints them as `DOCS` and `KITS`. Read the relevant doc before
authoring HTML scenes or using an unfamiliar command.

- Every scene is a local sandboxed `.html` document (`scenes/*.html`) with optional external seekable motion
  modules (`scenes/*-motion.js`). No inline `<script>`, no `<canvas>` drawing inside scene docs, no GSAP,
  and no wall-clock CSS animations.
- `film.mjs` + `edit/shot-plan.json` are the authoritative timeline (`size`, `fps`, `scenes[]`, `audio[]`),
  including manual edits in `clean_video`. `project.json` holds the brief, batches, and selection, never a
  competing timeline.
- Author at `1920×1080` (`30 fps`) by default; record macOS demos at native Retina/4K (`nanoframes record`)
  and deliver 4K masters (`3840×2160`) with `final --resolution landscape-4k` (`--scale 2`) + `nanoframes audit`.
- Map real product repos into `storyboard/screens.json` + `@2x` captures, round-trip through FigCraft
  (`video_project.py storyboard push|pull|kit`), and pull sharp assets into `assets/screens/`.
- Narration defaults to `nanoframes narrate` (ElevenLabs `eleven_v3` with restrained emotional tags + `--words`
  alignment, Kokoro offline fallback) + `nanoframes speech` → `edit/speech.json` + `edit/speech-cues.json`.
- Search and fetch cohesive SFX from the 111-FLAC + CC0 library via `video_project.py sfx list|search|get`.
  Music remains opt-in (ask before adding); when approved, score from `music/manifest.json` after Rough 1.
- `video_project.py preview` runs `nanoframes check --json`, `boards`, and optional `sample` without sealing.
- `render` runs `check`, `boards`, `rough` (draft) or `render --scale 1` (looks), and `review`.
  `seal --picture-unchanged-from` runs `nanoframes compare` on render. `video_project.py reference` runs
  `nanoframes study` + `teardown shots|audio`. All run with `DO_NOT_TRACK=1`.
- When bumping `nanoframes`, update the pinned commit SHA in root `package.json`,
  `plugin/skills/cleantake/package.json`, and `clean_video_editor/package.json`, and regenerate both lockfiles.
- `scripts/code_block.mjs` fills code blocks using pinned `shiki` and `@shikijs/magic-move`.
- FFmpeg loudness analysis writes its JSON object among stderr progress lines. Use `JSONDecoder.raw_decode`.
- Detached browser jobs must get a stable `TMPDIR`/`TMP`/`TEMP`.
- Thumbnails are a required post-render creative pass, not first-frame extraction. Sources freeze separately
  from the film batch so they do not affect scene-only edits. Review posters, selection gates, and final JPG
  delivery are described in `plugin/skills/cleantake/references/thumbnails.md`. Covers default to a large title,
  relevant supporting visuals, and no people or flashy backgrounds unless explicitly requested.
  Thumbnail-only brand routing follows explicit choices, then Hindsight, then a verified `remotely-works`
  subject repository, then generic. Notion is explicit-only. Profiles and asset preparation are in
  `plugin/skills/cleantake/references/thumbnail-brands.md`; do not retheme the film to brand its thumbnail.
- Packaged candidate and final videos use the finished thumbnail as exactly their first frame. Original
  renders stay unchanged. Packaging verifies video timing, frame count, audio packets/timestamps, and image
  similarity before accepting an output. It does not prepend a hold or create a second scene timeline.
- Verify thumbnail changes with an isolated one-second project: `init --mode lucky`, `seal`, `render`,
  `thumbnail`, `decide --actor-kind test`, then `final`. Confirm the review's poster loads and the final
  receipt links both file hashes.

## Creative rules learned the hard way

- A brand pack is a **reference, not a mandatory full-film skin**. White, black, mixed treatments, real product
  UI, and footage are all valid. Only an explicit user lock makes a creative choice mandatory.
- Do not treat a reference PDF's page decoration as official brand identity.
- Extract **all** visible HTML copy for the copy check, not just headlines and captions, and inspect rendered
  frames before delivery. Native checks pass on films with wrong text.
- Preserve quoted code and real identifiers through the copy check with `--allow`; do not rewrite factual
  source excerpts to satisfy a tone default.
- Author brand assets into the concept. Auto-inserting a logo before the title reads as a bare boundary.
- Remotely's design system specifies Roobert SemiBold 600 for display and Inter Regular 400 for body.
  Those two weights are all their site publishes. Heavier weights in old PDF layouts are not the brand;
  do not describe SemiBold as a fallback for them, and never extract a subset from the PDF.

## clean_video editor

`clean_video_editor/` is the integrated local Next.js editor. It pins its own `nanoframes` to the same revision as the skill and opens Nanoframes projects (`film.mjs`, `edit/shot-plan.json`, `scenes/*.html`) inside the projects folder. Install with `npm ci --workspace clean-video-editor --include-workspace-root=false --ignore-scripts --no-audit --no-fund`, then run `npm run dev` from the repository root; the editor listens on 5292. It has no database: projects, checkpoints and comments live on disk. Films live in `<films folder>/<repo>/<film>/`: the folder saved by `setup.sh --projects` in `~/.config/cleantake/config.json`, `~/Cleantake-projects` by default, and `CLEANTAKE_PROJECTS` overrides both. They sit beside each
repository's brand kits in `<repo>/templates/`; CleanTake writes nothing into the subject repository, and the editor
opens only projects inside that folder.

CleanTake edits the shared project directory; clean_video observes valid source updates and presents chat, annotation, layer selection and version history. Do not introduce a second editable timeline or a mandatory Keep/Discard gate. Acquire the project writer lock before every mutation, retain checkpoints, and keep steering/cancel available during agent work. Editor persistence belongs under the configured project and `.clean-video-editor/`, which stay untracked.

Use `npm run test:editor`, `npm run test:ui`, and the clean_video typecheck/build scripts to verify changes; `npm run test:agent` makes real model calls.

CleanTake must keep working without the editor: the editor depends on the plugin, never the reverse, and only through `plugin/CONTRACT.md`. `npm run test:standalone` copies `plugin/` alone into an empty folder, installs it, and makes a film with the editor stopped; it must pass before any plugin change ships.
