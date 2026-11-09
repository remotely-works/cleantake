# Flask in CleanTake

This editor lives alongside the CleanTake agent and shares its pinned HyperFrames runtime. Start with the [repository instructions](../README.md#local-flask-editor). The new project editor is at `/projects`; the inherited media review library is at `/assets`. Formal approval gates have been retired. Project chat, live updates, writer locking, checkpoint history, shared review, exports and clipboard delivery are implemented in `lib/editor` and `components/editor`. The header provides library/folder/video/scene navigation. The right sidebar switches between Assets, CleanTake and Feedback, with a compact annotation palette beside its pen button. Timeline clips can be moved between lanes and trimmed; these edits write the same source files under the project lock and preserve checkpoints.

The rest of this document describes the inherited media-review functionality retained during integration.

# Flask review clone

A working reconstruction of the observed flask.do workspace, review player, settings, marketing pages and agent interface. Auth, billing, subscription quotas, upload retention and seat limits are omitted.

## Run locally

Requires Node 22.13+ and a running PostgreSQL server. The app uses a separate `cleantake_flask` database. Defaults connect as your operating-system user on `127.0.0.1:5432`; override `DATABASE_URL` in `.env` when needed. No cloud account or R2 activation is required.

```sh
cd /Users/jcarbs/Code/cleantake/flask
npm ci
npm run db:migrate
npm run dev
```

Open `http://localhost:5292/assets`. Metadata is stored in PostgreSQL; videos, recordings, attachments, generated frames and multipart-upload state are stored under `.data/media/`. Override `MEDIA_STORAGE_PATH` to change that directory. Refreshes and application restarts preserve both stores.

`npm run dev` starts standard Next.js, the native media service, and Ollama if they are not already running. Existing services are reused. The native pipeline uses the installed `ffmpeg`, `ffprobe`, `whisper-cli`, Whisper model, Ollama and `qwen3:4b`. The Whisper model defaults to `~/.cache/whisper/ggml-base.en.bin`; override `WHISPER_MODEL` to use another model. `MEDIA_ENGINE_URL` defaults to `http://127.0.0.1:5293`.

For the production app, run `npm run build`, then `npm start`. The app binds to `127.0.0.1:5292`; pass `-- --port <number>` to select another port. Ctrl+C stops processes created by the launcher and leaves reused services, including PostgreSQL, running.

The existing workspace was imported from the previous local emulator with `npm run db:import:legacy`. This is a one-time import with a completion marker; the original `.wrangler/state` is preserved. New installations seed the sample workspace on first use.

## Feature map

| Surface           | Implemented behavior                                                                                                                                                              | Verification                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Home and library  | Upload, file drop, nested folders, rename, list/grid, sort/group/filter, search, recent assets, pins, multi-select, move, merge and recoverable deletion                          | API regressions and REA interactions                                                            |
| Folder            | Child folders/assets, activity, working files, title and sharing                                                                                                                  | Nested/cycle/cascade tests and page captures                                                    |
| Uploads           | Immediate asset link, chunked local multipart upload, progress, cancellation, persisted resume state, original-file preservation                                                  | Two-part 14.98 MB upload and SHA-256 equality                                                   |
| Imports           | Public direct media and public Drive download URLs, YouTube embedded review                                                                                                       | Direct URL import/proxy verified; Drive provider behavior and YouTube playback are not verified |
| Processing        | Native FFmpeg H.264/AAC proxy for non-web media, metadata, retained original                                                                                                      | ProRes MOV conversion and playable MP4 signature                                                |
| Player            | Video and image review, timestamp seek, playback speed, mute, fit/fill, fullscreen, keyboard controls, time/timecode/frame display, actual-frame filmstrip, PNG snapshot          | Browser playback/seek and native exact frame tests                                              |
| Versions          | Ordered versions, current selection, pinned links, rename, drag reorder, merge, split, deletion, side-by-side comparison and linked playback                                      | API reorder/move/split/merge tests; browser comparison                                          |
| Feedback          | Typed Markdown, mentions, slash commands, time/range/general anchors, attachments, drawing, undo/redo, labels, Done, filtering/sorting, edit/delete, threads, copy and deep links | Persistent range/drawing/reply tests and browser deep links                                     |
| Recorded feedback | Voice, camera and screen; switch visual sources while audio continues; waveform, playable clips, raw transcript, organized notes, timed segments and recording-time links         | Synthetic browser MediaRecorder test through upload/transcription/submit                        |
| Visual references | Store reviewed video times and drawing states during a recording; retrieve annotated and clean reviewed frames, screen captures and attached images over MCP                     | Recording persistence, frame visibility and native PNG pixel checks                             |
| Code and context  | Per-version Markdown notes; one immutable ZIP attachment; archive tree, text/image previews and original ZIP download                                                             | ZIP round trip and MCP directory listing                                                        |
| Sharing           | Link view/comment/none, feedback/download/context switches, exclusive versions, team members, shared-view presentation                                                            | Persistent defaults and read-only UI checks; auth enforcement is excluded                       |
| Activity          | Upload/version/folder/comment/reply events with version and comment links                                                                                                         | Persisted activity and REA capture                                                              |
| Settings          | Team name/icon/default sharing, members and roles, profile/avatar, label categories/color/order, agent prompts/endpoints                                                          | Persistent CRUD and settings captures                                                           |
| Agents            | 29 MCP tools, 16-tool read-only endpoint, initialize/discover/ping, resources, prompts, long polling, uploads, feedback, exact frames and working files                           | JSON-RPC integration and parity regressions                                                     |
| Public pages      | Home, pricing, about, comparison/use-case articles, privacy, terms, security, MCP docs; text discovery files                                                                      | Captured reference content and browser page checks                                              |
| Routing           | Current and pinned asset URLs, folders, comment queries, settings queries, legacy redirects, working-file redirect and 404                                                        | Route inventory and runtime checks                                                              |

Authentication callbacks, OAuth consent, invitations, password access and restricted admin pages are excluded with auth. Plan upgrades, payment, quotas and expiration are excluded with limits. Pricing remains a public content page.

## Review workflow additions

Historical review metadata is preserved, but reviewer assignment, deadlines and approval gates are no longer in the interface. Updates show mentions and replies with persistent read state. Its member switch selects a local workspace identity; it does not authenticate a user.

The Share dialog creates independent `/s/<token>` links with a pinned or latest version, passphrase, expiration, revocation and comment/download permissions. Link-scoped API and media routes enforce those controls, including HTTP range playback. Passphrases are hashed, sessions expire, changing a passphrase invalidates existing sessions, and hashes are excluded from workspace state. The original local owner API and legacy `?review=1` views remain trusted local surfaces. This is not a public multi-user deployment or an authentication layer around the whole application. Streamed media can always be captured by a viewer.

Audio files use the same version and feedback workflow, with a generated waveform, playback and range notes. The existing image/video comparison viewer now supports zoom, native-size inspection, bounded panning and a minimap. Media and drawings share a transform, so annotations retain their source coordinates.


Run `npm run test:workflow` against the running app. Set `PLAYWRIGHT_MODULE` to an installed Playwright module to include headless Chrome checks. For this workstation it is `/Users/jcarbs/Code/rea/node_modules/playwright-core/index.mjs`.

## Architecture

Standard Next.js serves the UI and API routes. PostgreSQL stores JSONB records in the indexed `records` table. Local disk stores original uploads, proxies, feedback recordings, attachments and extracted frames. Media and attachment uploads use 8 MB parts with persisted resume state. The Node media service runs FFmpeg, whisper.cpp and Ollama locally. AI processes feedback audio, not the uploaded review video.

The MCP endpoint is `/mcp` (also `/api/mcp/mcp`); read-only tools are at `/api/mcp/readonly`. These local endpoints require no token. `get_guide` describes the clone workflow. The served discovery files refer to this app.

## Verify

Keep the app on port 5292 and its media service on port 5293:

```sh
npm run typecheck
TEST_ORIGIN=http://127.0.0.1:5292 npm run test:product
npm run test:parity
npm run test:media
npm run test:native
npm run test:annotations
npm run test:review-ui
npm run test:review-mobile
npm run test:recording-ui
```

Tests create their own items and remove them. Evidence is saved in `../evidence/clone/`. REA scenarios and their retained results are there too. The desktop, mobile and recording UI checks complete 75 REA steps against the production Next.js server with zero console errors. Browser recording tests use synthetic audio and canvas tracks; no microphone, camera or real screen content was recorded.

The upload and annotation comparison is in `../evidence/clone/upload-annotation/comparison.html`, with live Flask captures and matching 1280 × 800 shared-review screenshots. This verifies the tested upload, drawing, timestamp, seek and reload workflow. Header and feedback-control styling still differ. To regenerate local screenshots after the regression checks, run `node scripts/capture-upload-annotation.mjs` followed by `node scripts/capture-shared-review.mjs`. These capture scripts retain a named proof asset for inspection.

## Parity boundaries

This is an independently implemented clone of observed behavior, not recovered flask.do source. There is no basis to certify every pixel, hidden state, AI output or undocumented API response as identical.

The app runs locally with PostgreSQL and disk storage. Cloud deployment is intentionally deferred. No ChatGPT Sites runtime, connector, hosting manifest or deployment workflow is used.

YouTube review uses the IFrame API. Optional file extraction is implemented with yt-dlp, but the tested public video returned HTTP 403 in this environment. Authenticated Google Drive picking is excluded with auth; a public Drive file must permit direct download. Recorded pointing links use available transcription segment timings and saved review moments; the original proprietary AI's exact wording and word alignment are not reproduced.

Shared-view controls are a presentation mode, not a security boundary: authentication is deliberately omitted. The local server binds to loopback.
