# clean_video editor

The local Next.js editor for Clippy and HyperFrames. Editable projects live at `/projects`; uploaded media and reusable brand packages live at `/assets`.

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

Uploaded-media reviews expose MCP at `/mcp`, with read-only tools at `/api/mcp/readonly`. Editable source projects use `/api/editor` and `skills/cleantake/scripts/clean-video.mjs`. These are separate interfaces to different kinds of video work.

## Verification

```sh
npm run test:editor
npm --workspace clean-video-editor run typecheck
npm run build
node clean_video_editor/scripts/test-editor-branding-ui.mjs
node clean_video_editor/scripts/test-editor-ui.mjs
npm --workspace clean-video-editor run test:product
node github-app/scripts/test-editor-handoff.mjs
```

Browser and API tests require the app on port 5292. The full editor UI test uses the configured Clippy login to make a real edit. Native media tests require FFmpeg, Whisper and the configured local model services.
