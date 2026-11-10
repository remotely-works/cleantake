# clean_video editor

The local Next.js editor for Clippy and HyperFrames. Every video opens in the project workspace at `/projects`; original media and reusable brand packages live at `/assets`.

## Run

From the repository root, with Node 22.13+, PostgreSQL, FFmpeg and the plugin dependencies installed:

```sh
npm install
npm --workspace clean-video-editor run db:migrate
npm run dev
```

Open <http://127.0.0.1:5292/projects>. The media service listens on 5293. PostgreSQL uses the existing `cleantake_flask` database so upgrading retains the media library; `DATABASE_URL` overrides it. Uploaded media remains in this directory’s `.data/media/`, configurable with `MEDIA_STORAGE_PATH`.

Project source stays in its registered directory. Editing metadata and checkpoints remain under `.flask/` within each project, and the repository’s `.flask-editor/` directory retains the project registry. These persisted identifiers are unchanged by the source-directory rename.

## Editing and review

- Select a scene, layer or time range, then ask Clippy to edit it.
- Use `@` to reference project context and `/` for actions and saved workflows.
- Review source-based diffs, compare versions and undo an editing turn.
- Add timestamped feedback, replies, drawings and voice notes.
- Set a brief, apply brand packages and protect creative choices.
- Create review links with version pinning, comment access, passphrases and expiration.
- Export an MP4, then download or copy it to the clipboard.

The local owner workspace has no authentication. Share-link controls apply to the associated review routes, not to the entire installation. Configured AI and media services may send requests to external providers.

Uploaded videos become single-clip HyperFrames projects. Existing media versions map to source checkpoints, and feedback and sharing use the same project records as generated videos. Original media stays intact. Existing `/a/` and `/s/` links open the project editor and shared review, including pinned versions.

To import the existing media library after upgrading, run this once while the app is running:

```sh
npm --workspace clean-video-editor run migrate:workspace
```

All source and guidance changes share the same lock, rollback, validation and checkpoint path. Subtitle visibility and presets, exact text replacement, audio gain/fades, and clip moves/trims use one deterministic executor shared by the UI and Clippy’s project tools. Every operation verifies its result and preserves undo/redo. Retryable failures roll back before each of at most three attempts. After three failures, Clippy receives the original request, arguments and complete attempt diagnostics; it may repair project source, with the same postcondition checks. Stale or ambiguous targets, invalid inputs, cancellation and protected choices stop immediately. Operation IDs prevent repeated execution after a completed request. Clippy handles open-ended edits through the same transaction.

The project observer compiles one source description for the player, timeline, references and diffs. State reads return published snapshots; clients poll a small revision token before fetching changed state. Native frame extraction returns a cached image or an explicit error and never depends on an open browser.

The existing `/mcp` and `/api/mcp/readonly` media APIs remain compatibility interfaces. Project editing uses `/api/editor` and `skills/cleantake/scripts/clean-video.mjs`.

## Verification

```sh
npm run test:editor
npm --workspace clean-video-editor run typecheck
npm run build
node clean_video_editor/scripts/test-editor-branding-ui.mjs
node clean_video_editor/scripts/test-editor-ui.mjs
node clean_video_editor/scripts/test-operation-recovery.mjs
node clean_video_editor/scripts/test-unified-workspace.mjs
node clean_video_editor/scripts/test-editor-subtitles-ui.mjs
npm --workspace clean-video-editor run test:native-frames
npm --workspace clean-video-editor run test:product
node github-app/scripts/test-editor-handoff.mjs
```

Browser and API tests require the app on port 5292. The full editor UI test uses the configured Clippy login to make a real edit. Native media tests require FFmpeg, Whisper and the configured local model services.
