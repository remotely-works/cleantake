# clean_video editor

The local Next.js editor for CleanTake projects and Clippy. Every video opens at `/projects`.

## Run

From the repository root, with Node 22.13+, FFmpeg and the plugin dependencies installed:

```sh
npm ci --workspace clean-video-editor --include-workspace-root=false --ignore-scripts --no-audit --no-fund
npm run dev
```

Open <http://127.0.0.1:5292/projects>. Project source stays in its registered directory. Editing metadata and checkpoints live under `.clean-video/` in each project; the repository's `.clean-video-editor/` directory holds the project registry. Projects must live in the films folder shared with CleanTake: the one chosen with `setup.sh --projects`, `~/Cleantake-projects` by default, or `CLEANTAKE_PROJECTS`; projects created here go in its `clean_video/` folder.

## Editing and review

- Select a scene, layer or time range, then ask Clippy to edit it.
- Use `@` to reference project context and `/` for actions and saved workflows.
- Review source-based diffs, compare versions and undo an editing turn.
- Add timestamped comments, replies, drawings and voice notes.
- Browse, add, replace and delete the project's media in the Assets panel; files in use cannot be deleted.
- Set a brief, apply brand packages and protect creative choices. Brand packages live in `<films folder>/<repo>/templates/`, beside that repository's films, and are shared with CleanTake.
- Create review links with version pinning, comment access, passphrases and expiration.
- Export an MP4, then download or copy it to the clipboard.

The editor has no authentication and listens on 127.0.0.1 only. Share-link controls apply to the review routes. The editor pins its own HyperFrames, matching the plugin, and reads the plugin only for the block catalog (`CLEANTAKE_SKILL`, default `plugin/skills/cleantake`); everything else it shares with CleanTake is listed in `plugin/CONTRACT.md`. Clippy runs on the installed Codex CLI by default; set `CLEAN_VIDEO_AGENT=claude` to use the installed Claude Code CLI instead. Each uses its own existing login.

Every source and guidance change takes the project writer lock, validates, and records a checkpoint. Subtitle visibility and presets, exact text replacement, audio gain and fades, and clip moves and trims use one deterministic executor shared by the UI and Clippy's project tools. Each operation verifies its result and supports undo and redo. Retryable failures roll back before each of at most three attempts; after that Clippy receives the request and the attempt diagnostics. Stale or ambiguous targets, invalid input, cancellation and protected choices stop immediately.

One source description feeds the player, timeline, references and diffs. Each open editor polls a small status endpoint; that poll also records source edits made outside the editor and recovers interrupted runs, so only open projects are watched. Clients fetch full state only when the revision changes. Agents and scripts use `/api/editor` through `plugin/skills/cleantake/scripts/clean-video.mjs`.

## Verification

```sh
npm run test:editor          # unit tests
npm run test:ui              # browser tests on an isolated production server
npm run test:agent           # agent tests with Codex; add -- --agent=claude for Claude
npm --workspace clean-video-editor run typecheck
npm run build
```

Every test run uses a temporary project registry and project directory, never your own projects. Browser and agent tests build the app and start their own server on a random port. Without `--agent`, the `codex` and `claude` commands are replaced by stubs that fail, so tests that need a model live in `scripts/test-agent-*.mjs` and run only with `--agent`.
