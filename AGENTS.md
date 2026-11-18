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

`bash plugin/skills/cleantake/scripts/setup.sh` prints `HF` and `PY`. It installs the pinned `hyperframes` npm tree
inside the skill and a Python venv in `~/.cache/cleantake`. Needs Node 22+, Python 3.12+, FFmpeg and ffprobe.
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
The website uses Ramp-derived layout and regular-weight self-hosted DM Sans, with `#E4F222` as its
only accent and near-black links/focus rings. Do not reintroduce blue or copy Ramp's brand assets.
Keep colours inside authentic editor screenshots unchanged. Design references are in `website/README.md`.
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
without approval. The Worker queues and publishes jobs; a Cloudflare Container (`Renderer`,
`github-app/renderer.Dockerfile`) renders them and the Worker stores videos in private R2.
No GitHub Action is involved. We pay for planning and narration through Worker secrets.
`npm run check` and `npm run deploy` build the renderer image with Docker; with no local disk room,
prefix them with `DOCKER_HOST=ssh://agentic-mac`. Hosted setup is in [`github-app/operations.md`](github-app/operations.md).
`npm run analyze-pr -- remotely-works/cleantake <pr-number>` runs the separate Jan-only, analysis-only
local pilot through the configured ai-api-sub-bridge endpoint. It does not generate or publish a video;
see `github-app/README.md` for scope, limits, receipt paths, and lock recovery.
An optional Mac runner (control page and queue poller, user LaunchAgent `works.remotely.cleantake` at
`http://127.0.0.1:8790`) can also lease jobs; it is off on the agentic MacBook. `node scripts/setup-runner.mjs`
and `node scripts/connect-runner.mjs` from `github-app/` set it up; logs and stop commands are in operations.md.
For foreground development, stop the service before `npm start`. The control page checks the bridge
connection; this app must never launch Codex, expose ChatGPT sign-in, or use local login as a fallback.
When the bridge is unavailable, planning falls back to OpenRouter (`OPENROUTER_API_KEY`, zero data retention).
`npm run render-pr -- remotely-works/cleantake <pr-number>` produces a real 30-second draft and thumbnail
under `<films folder>/<repo>/` using the core project CLI. It retains paid narration and freezes sources normally.

## AI Bridge boundary

The separate `remotely-works/ai-api-sub-bridge` repo owns the generic OpenAI-compatible host API,
web-safe client, Codex login/execution, setup CLI, local service, and stable networking. This repo pins
its client package and owns PR policy, evidence, film planning/validation, the provider order and
OpenRouter fallback (`github-app/src/planning-providers.mjs`), rendering, and publishing. Do not duplicate the host runtime or use a sibling checkout path.
The app-specific live check is `npm run prove-bridge` from `github-app/`; its receipt
is private and its synthetic input does not prove production webhook delivery.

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

The renderer is Hyperframes (npm, Apache-2.0). Its docs ship inside the pinned package; `setup.sh` prints their
folder as `DOCS`. Read the relevant one before authoring HTML or using an unfamiliar command.

- Style a sub-composition root by **ID inside its `<template>`**. Root-class selectors are rejected, and host
  stylesheet rules do not reach imported scene roots. Use explicit classes for themed panels, never
  style-attribute substrings, which animation can reserialize.
- Keep each scene's captions inside that scene.
- Give timed speech clips one `data-audio-group="voiceover"` and carve the bed against that group, not a
  hand-maintained clip list.
- **Check and render the same rebased index.** Preflight can resolve `data-composition-src` from the project
  root, so a direct `render --composition candidates/b.html` can pass a check the staged entry failed.
- Keep `check --json` stdout and GPU diagnostic stderr in separate files. Merging them breaks JSON parsing.
- FFmpeg loudness analysis writes its JSON object among stderr progress lines. Use `JSONDecoder.raw_decode`.
- Detached browser jobs must get a stable `TMPDIR`/`TMP`/`TEMP`. Inheriting a tool call's temp dir makes
  Puppeteer fail `mkdtemp` with `ENOENT` after the call ends.
- `hyperframes compare` renders variants into one labeled sheet. Check it before hand-rolling a review page.
- `plugin/skills/cleantake/references/engine.md` maps each cleantake step to the engine feature it should use.
  `render` surfaces every `check` warning and writes `snapshot --review` sheets; `candidates/<c>.motion.json`
  is staged as the root's `index.motion.json`, because sidecars beside scene files are not discovered.
- `hyperframes add` copies to the clipboard by default; always pass `--no-clipboard`.
- When bumping `hyperframes`, change it in both `plugin/skills/cleantake/package.json` and `clean_video_editor/package.json`, diff the new `dist/skills/` docs against the old ones for
  instructions that install, sign in, upload, or send data, and add a row to `references/engine.md` § Overrides.
- `plugin/skills/cleantake/references/packs.md` is the single source for packs; `video_project.py` parses its `### \`name\``
  sections. Every pack item must be a kept catalog item. `scripts/code_block.mjs` fills `code-*` blocks using the
  pinned `shiki` and `@shikijs/magic-move` in `plugin/skills/cleantake/package.json`.
- `video_project.py preview` stages a working candidate like `render`, runs `check` and `snapshot`, and seals nothing.
- `video_project.py gallery` (`scripts/gallery.py`, template `assets/gallery/index.html`) renders every kept item
  with default settings into `~/.cache/cleantake/gallery/<engine version>/` and opens a local page grouped by pack.
  Defect notes, dark-ground items, and demo markup for style-only snippets live in `catalog.json` § `gallery`.
  After an engine bump, run it once and add notes for anything that renders wrong or fails.
- `plugin/skills/cleantake/references/catalog.json` curates the engine catalog (104 kept of 448 at v0.9.23; every item
  labelled). After an engine bump, run `video_project.py catalog` and label any item it lists as not reviewed.
- `render` measures pacing with `measure events`; `seal --picture-unchanged-from` runs `diff` on technical
  revisions and blocks review when the picture moved; `video_project.py reference` turns a reference film
  into numbers. All run with `DO_NOT_TRACK=1` and write engine scratch files into a temporary directory.
- HTML timing is authoritative, including manual edits in clean_video. `project.json` holds the brief, batches, and
  selection, never a competing scene timeline.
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
  `thumbnail`, `decide --actor-kind test`, then `final`. Use a static `data-no-timeline` thumbnail composition
  at the film's aspect ratio. Confirm the review's poster loads and the final receipt links both file hashes.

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

`clean_video_editor/` is the integrated local Next.js editor. It pins its own `hyperframes` and `gsap` to the same versions as the skill and reads only `catalog.json` from the plugin, at `CLEANTAKE_SKILL` (default `plugin/skills/cleantake`). Install with `npm ci --workspace clean-video-editor --include-workspace-root=false --ignore-scripts --no-audit --no-fund`, then run `npm run dev` from the repository root; the editor listens on 5292. It has no database: projects, checkpoints and comments live on disk. Films live in `<films folder>/<repo>/<film>/`: the folder saved by `setup.sh --projects` in `~/.config/cleantake/config.json`, `~/Cleantake-projects` by default, and `CLEANTAKE_PROJECTS` overrides both. They sit beside each
repository's brand kits in `<repo>/templates/`; CleanTake writes nothing into the subject repository, and the editor
opens only projects inside that folder.

CleanTake edits the shared project directory; clean_video observes valid source updates and presents chat, annotation, layer selection and version history. Do not introduce a second editable timeline or a mandatory Keep/Discard gate. Acquire the project writer lock before every mutation, retain checkpoints, and keep steering/cancel available during agent work. Editor persistence belongs under the configured project and `.clean-video-editor/`, which stay untracked.

Use `npm run test:editor`, `npm run test:ui`, and the clean_video typecheck/build scripts to verify changes; `npm run test:agent` makes real model calls.

CleanTake must keep working without the editor: the editor depends on the plugin, never the reverse, and only through `plugin/CONTRACT.md`. `npm run test:standalone` copies `plugin/` alone into an empty folder, installs it, and makes a film with the editor stopped; it must pass before any plugin change ships.
