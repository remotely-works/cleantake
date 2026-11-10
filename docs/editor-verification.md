# clean_video editor verification

The integrated editor runs from this repository at `http://127.0.0.1:5292/projects`. The agent and editor share HyperFrames 0.9.23; the original flask_do checkout was not changed during this implementation.

## Automated checks

| Check | Result | What it verifies |
| --- | --- | --- |
| `npm run test:editor` | 13 groups passed | Shared project metadata, real composition compilation, versioned layer/range comments and drawings, exclusive writer lock, allowed steering, valid live refresh, invalid-source fallback, restore/history, path boundaries, passphrases/revocation, real audio waveforms, orphan recovery, 104-item curated catalog, and importing completed renders without stale downloads. |
| `TEST_ORIGIN=http://127.0.0.1:5292 npm --workspace clean-video-editor run test:product` | 10 checks passed | Inherited PostgreSQL workspace, uploads, versions, byte-range playback, feedback, sharing, MCP and recoverable deletion. |
| `TEST_ORIGIN=http://127.0.0.1:5292 npm --workspace clean-video-editor run test:parity` | 5 groups passed | Inherited defaults, version operations, replies, read-only MCP and deletion. |
| `TEST_ORIGIN=http://127.0.0.1:5292 npm --workspace clean-video-editor run test:annotations` | 11 checks passed | Drawing/time anchors and inherited annotation/agent iteration. |
| `node clean_video_editor/scripts/test-editor-ui.mjs` | Passed with zero browser exceptions | Real preview element selection, feedback-to-agent, a real Codex-backed edit, project locking, automatic live update, checkpoint history, comparison, sharing, playback and mobile width. This test uses the installed Codex login and retains its named demo project. |
| `node clean_video_editor/scripts/test-editor-timeline-ui.mjs` | Passed | Sidebar switching, waveforms, effects, drag/trim/lane edits, reload persistence, timeline zoom and mobile layout. |
| `node clean_video_editor/scripts/test-editor-annotations-ui.mjs` | Passed | Anchored vertical pen palette, portrait/landscape/mobile layout, colors, undo/redo, clear recovery, saved annotations and preview zoom. |
| `node clean_video_editor/scripts/test-editor-navigation-ui.mjs` | Passed | Folder-scoped sibling videos, state reset when switching projects, scene seeking, library navigation and keyboard/mobile dropdowns. |
| `npm --workspace clean-video-editor run typecheck` | Passed | New and inherited TypeScript components and routes. |
| `npm --workspace clean-video-editor run lint` | Zero errors | Existing style/image and unused-variable warnings remain; new React code does not use effects. |
| `npm run build` | Passed | Production Next.js build, including project, review and editor API routes. |

The UI test is a real model-backed smoke test, not a canned agent response. It may incur normal model usage and takes longer than the deterministic integration suite.

## Additional real runtime checks

- CleanTake changed a selected title while the same project remained visible in clean_video. The new text persisted and a completed checkpoint was created.
- CleanTake removed a closing scene and changed both the composition and master timeline from 16 seconds to 8 seconds. clean_video’s scene list, duration and visible preview updated.
- An explicitly ambiguous two-title request produced a clarification question and an `awaiting_input` state.
- Cancelling a live run returned the project to its starting checkpoint and released the writer lock.
- A recorded speech file was uploaded and transcribed locally to `Five upgrades to the way you review.` The returned recording can be played back in feedback.
- Export rendered a real MP4 through the pinned HyperFrames CLI. The clipboard endpoint copied that file successfully.
- The product-video capture script exercised two more real agent edits, before/after history, independent sharing, and a completed export.
- The completed product film opened from its original source directory with nine scenes, ten playable narration clips, working thumbnails and timeline waveforms. Scene navigation includes audio that spans scene boundaries. Imported renders are retained with their completed checkpoint.

## Product walkthrough

- Editor: [Open the editable film](http://127.0.0.1:5292/projects/59464b46789f4dfe).
- Source: `.cleantake/flask-editor-product`.
- Packaged video: `.cleantake/flask-editor-product/out/previews/20261109T174336-57826c04/cleantake-product-agentic-video-editor.mp4`.
- Duration and format: 60.00 seconds, 1920×1080, 30 fps, H.264/AAC. English Darian narration.
- Render checks: zero HyperFrames warnings; all beat, phone-size and seam sheets inspected; matching thumbnail inspected at full size and 320 pixels; copy check passed.
- Measured audio: −14.47 LUFS, −1.89 dBTP. The actual MP4 file was copied to the macOS clipboard.

## Checklist evidence map

| IDs | Implementation and evidence |
| --- | --- |
| A01–A06 | Root workspaces and lockfile; `clean_video_editor/lib/editor/storage.mjs`, `preview.mjs`; `skills/cleantake/scripts/clean-video.mjs`; integration groups 1, 4 and 10. |
| B01–B03 | Retired approval route and control, simplified `review-workflow.tsx`, project summaries/read state, completed-checkpoint sharing; regression checks and protected-link integration test. |
| C01–C05 | `clean_video_editor/components/editor/Editor.tsx`, `store.ts`, and the HyperFrames runtime protocol; browser selection/playback/locking/layout checks. |
| D07–D11 | Versioned comments, drawings, voice recordings/transcription, contextual chat and visual range targeting; annotation suite, UI smoke test, real clarification and trim runs. |
| E01–E06 | `runs.mjs`, `editor-worker.mjs`, source watcher/preview compiler, checkpoint storage; real edit/trim/cancel flows and lock, restore, orphan-recovery integration groups. |
| F01–F05 | Shared-directory registration, CLI/skill handoff, protected exports and file clipboard, persisted state; UI smoke test and actual render/clipboard checks. |

## Operational boundaries

- This is a local application. It does not add internet-facing authentication or remote collaboration to the inherited local server.
- Codex must already be installed and signed in for chat-driven edits. No fallback agent is silently substituted.
- Speech transcription needs local FFmpeg, whisper-cli and the configured Whisper model. The recording is retained if transcription is unavailable.
- Only one agent run writes a project at a time. Human navigation and chat remain available while project mutations are locked.
- Shared links reference completed checkpoints; live working-source updates remain in the editor.
- Direct clip movement, lane changes and edge trimming update source HTML under the project lock. Linked media and relative timing require a CleanTake edit. Keyframes, arbitrary resizing, CSS/property inspectors and a full catalog browser remain outside the normal UI.
- Video source, uploads, checkpoints, logs, and generated renders remain local and ignored by Git. Existing source projects are not deleted or moved when registered.
