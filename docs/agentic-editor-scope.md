# clean_video agentic video editor: agreed scope

This is the working product scope and implementation checklist. Keep these IDs when reviewing changes. Checked discovery items are verified facts; unchecked delivery items are not implemented.

## Product

Clippy is the agent in charge of creating and editing videos. It understands HyperFrames and can use its composition, media, validation, and rendering capabilities directly. clean_video is the human-facing editor and review platform that displays the project as Clippy works on it.

The chat on the right is the main communication channel between the human and Clippy, similar to Lovable. A request starts work on the shared project, and the human sees the video change live as Clippy removes a scene, trims a clip, changes text, or adjusts audio. This replaces the earlier model in which the editor waited for a finished proposal and required Keep before displaying the change.

The experience should feel like an agentic Screen Studio for AI-generated videos. People describe outcomes, point at elements, annotate frames, and inspect results. They do not need to learn a traditional video editor.

One project has two modes, using the same version, playhead, and selection:

- **Feedback:** watch, point, annotate, discuss, and resolve comments.
- **Edit with agent:** inspect scenes and layers, identify a target, converse with Clippy, and watch changes appear live.

While Clippy is changing the project, clean_video enters a project-wide busy state. People can watch, read the conversation, send steering messages, and cancel. They cannot make competing project changes, upload or replace assets, annotate, restore versions, start another edit, change sharing, or export an in-progress state. Controls unlock when the run finishes or cancellation/failure has settled safely.

A user can also ask Clippy to generate a video from outside clean_video. Clippy can open the result in clean_video for review or copy the rendered video file to the clipboard without opening the editor.

## Verified starting point

- [x] D01 — The CleanTake plugin currently pins `hyperframes` to `0.9.23` in its manifest and lockfile. This is the initial compatibility baseline, not a claim about the latest registry version.
- [x] D02 — The currently curated CleanTake catalog contains **104 unique kept items**, across 12 categories. The earlier “102” was an approximate reference. Reuse the actual curated manifest; do not encode either number as a permanent product limit.
- [x] D03 — HyperFrames 0.9.23 provides modular Studio/player components, element selection, a read-only timeline, and switches for hiding keyframes and audio effects.
- [x] D04 — Clippy currently opens a complete Studio in a separate working copy and detects changed files before another sealed version. The integrated implementation now observes the shared project and presents live changes in clean_video.
- [x] D05 — The inspected HyperFrames “Describe a change” flow creates a contextual prompt and copies it to the clipboard. Persistent in-product agent chat and job execution still need integration.
- [x] D06 — The clickable [editor prototype](../prototypes/agent-editor/index.html) preserves the earlier design exploration. The working application in `clean_video_editor/` now implements live editing and the project-wide busy state; the prototype is not the implementation.

Evidence: [CleanTake manifest](/Users/jcarbs/Code/cleantake/skills/cleantake/package.json), [curated catalog](/Users/jcarbs/Code/cleantake/skills/cleantake/references/catalog.json), [CleanTake Studio integration](/Users/jcarbs/Code/cleantake/skills/cleantake/scripts/video_project.py:857), [Studio exports](/Users/jcarbs/Code/hyperframes/packages/studio/src/index.ts), [timeline options](/Users/jcarbs/Code/hyperframes/packages/studio/src/player/components/TimelineTypes.ts).

## Agreed interface decisions

| ID | Area | Scope |
| --- | --- | --- |
| U01 | Preview and playback | Keep play, pause, seeking, frame stepping, fullscreen, and zoom. Use the actual composition runtime. |
| U02 | Scenes | Use header breadcrumbs for scene navigation and the timeline for the visual overview. Do not duplicate scenes in the sidebar or expose source paths. |
| U03 | Assets | Keep project assets, uploads, previews, search, and useful media filters in one switchable sidebar. Selecting an asset can attach it to an agent request. |
| U04 | Curated catalog | Keep the full CleanTake-filtered set available internally, including its category information. Do not put the full component catalog in the default editing sidebar. |
| U05 | Suggested catalog options | The agent can present a small set of relevant visual options inside the conversation when a choice would help. Do not expose rejected catalog items. |
| U06 | Bottom timeline and layers | Keep navigation, scene/layer selection, waveforms, and time-range selection. Allow direct clip movement, lane changes and edge trimming with locked source writes and checkpoints. Allow comments and instructions on an audio track or individual layer, not only the whole video. |
| U07 | Preview selection | Make selecting an element central. Carry its identity, scene, version, time, and visual context into comments and agent requests. |
| U08 | Clarification | When the target or requested change is ambiguous, the agent highlights or previews its interpretation and asks a focused question before editing. Do not add confirmation to an already precise request. |
| U09 | Annotation | Preserve clean_video drawing and frame/range annotations. Use them as evidence and pointing context for the agent. |
| U10 | Manual editing | Support direct clip movement and edge trimming. Preserve the source-based timeline, writer lock and recovery checkpoints. Linked clips and relative timing remain agent edits; arbitrary resizing, splitting and keyframes remain excluded. |
| U11 | Audio | Keep waveform inspection and track/range targeting. Mixing, ducking, fades, effects, and automation are agent operations. |
| U12 | Technical controls | Exclude CSS/property inspectors, code, variable bindings, shaders, motion controls, and automation lanes from the normal interface. Preserve their capabilities underneath. |
| U13 | Layout | One right-hand sidebar with its icon rail on the left edge. Assets, Clippy and Feedback share the panel. Annotate opens a vertical floating palette beside its rail icon; Collapse sits at the bottom. No user-managed docking system. |
| U14 | Export | Simple export with sensible defaults. Hide encoding/backend details. A user can export the current version or copy the rendered file to the clipboard. |
| U15 | Live edits and busy state | Show valid intermediate project changes while Clippy works. Clearly display the active operation and lock competing project actions for everyone until the run settles. |
| U16 | Completion | Finish the edit in the shared project and report the result in chat. Offer comparison and undo without a mandatory Keep/Discard gate after every instruction. |

### Assets versus catalog

Project assets are the team's media files. Catalog items are reusable visual components used to construct a video. Preserve the curated catalog categories for Clippy and on-demand suggestions; do not turn all 104 components into a required browsing step. Media filters and catalog categories are different systems.

## Frame.io-inspired additions: keep, simplify, remove

These are scope decisions for the next implementation, not claims that removal has already happened.

| Feature | Decision | Resulting behaviour |
| --- | --- | --- |
| Version approval states | Remove from the primary workflow | No mandatory Needs review / Changes requested / Approved process, and no replacement Keep gate after each edit. A completed agent run creates a version. |
| Assigned reviewer, review deadline, decision modal | Remove | No reviewer assignment form, deadlines, overdue queue, or approval history interface. Preserve existing historical data during migration. |
| Actionable review inbox | Simplify | Retain mentions, replies, unread state, and results awaiting the user's attention. Remove review-assignment and overdue sections. Keep updates secondary to the project. |
| Independent share links | Keep, simplify | Straightforward sharing for the latest completed shared cut or a pinned version. An external review link does not follow unstable intermediate edits. Put passphrases, expiry, revocation, and download controls under advanced settings. |
| Audio review | Keep | Waveforms, listening, time ranges, and feedback remain useful editing inputs. |
| Precision zoom and pan | Keep | Support accurate pointing and inspection without adding property controls. |
| Version comparison | Keep readily available | Compare before and after an agent run with synchronized playback and a concise change summary. It is an inspection tool, not a required approval step. |
| Timestamp comments, drawings, replies, mentions | Keep | Core feedback workflow; comments can become explicit agent requests. |
| Feedback resolution | Keep, lightweight | The agent links its work to the originating comment. It does not silently mark the comment resolved. |
| Asset library and folders | Keep outside the editor | Project organization should not fill the editing workspace with management controls. |
| Code/context attachment browser | Hide from normal editing | Preserve source material and technical context for agents without asking users to browse implementation files. |
| Deferred HyperFrames handoff stash | Keep parked | Reassess against this architecture before reusing it. Do not apply the whole stash as the integration plan. |

## Ownership and compatibility

| Owner | Responsibilities |
| --- | --- |
| **clean_video** | Display the shared project and live preview; provide chat, selection, annotations, feedback, run status, busy controls, history/comparison, sharing, and export surfaces. It is the editor, not the creative agent. |
| **Clippy** | Own creative generation and project edits; interpret the brief and chat, use HyperFrames directly, choose curated components, clarify ambiguous intent, mutate project sources, validate changes, render outputs, and report progress/results to clean_video. |
| **HyperFrames** | Execute composition playback, timing, selection/inspection support, validation, frame capture, and rendering. |

Use a single shared dependency pin and project format so the agent and editor agree on the HyperFrames version. Keep 0.9.23 as the initial baseline. The pin belongs to the combined package/workspace, rather than making clean_video a service through which Clippy must route every HyperFrames operation. Clippy retains direct access to HyperFrames and its own creative workflow. Record the compatible curation revision alongside the engine version.

### Folder and module direction

Prefer one codebase/folder, with the CleanTake repository as the likely home. Use **Clippy** as the agent name and **clean_video** as the editor name. Keep existing storage and integration identifiers compatible. Separate agent and editor modules inside that codebase, not separate competing project copies or engine installations. The editor has been copied into `clean_video_editor/` in the CleanTake repository; both modules now share the root workspace and runtime pin. The original flask_do checkout is preserved.

Each video has one shared project directory: composition sources, assets, metadata, checkpoints, and rendered artifacts. Clippy writes the sources; clean_video observes them and refreshes its preview. There is no requirement to upload a newly rendered MP4 back into clean_video after every small edit before the human can see it.

Use one composition source of truth. Do not maintain a separate editable clean_video timeline that can disagree with the HTML/HyperFrames composition. The visible timeline is derived from that project.

A project version includes the editable composition, required assets and references, engine/curation compatibility information, and rendered output. An MP4 alone is a reviewable video; it does not recreate its original editable layers. It may be imported as a single media clip.

## Version and collaboration rules

1. A request records its starting checkpoint. Selections and annotations identify the project revision they describe.
2. Before mutation, acquire a project-wide single-writer lock and save a recoverable checkpoint. One Clippy run can change a project at a time, across all tabs and collaborators.
3. Clear requests can start immediately. Ambiguous requests first highlight the target or interpretation and ask in chat.
4. Clippy changes the shared working project. clean_video shows valid intermediate changes live, including scene removal, trimming, layer changes, and refreshed timeline structure. Do not expose partially written or invalid files as a broken preview; retain the last valid preview while the next valid update is prepared.
5. During a run, human project mutations are locked. Chat remains available for clarification, steering, and cancellation; steering joins the active run rather than starting a competing writer. Watching playback and reading existing comments remain available.
6. On completion, validate the project, save a completed checkpoint, report what changed in chat, and unlock controls. The completed edit is current without a separate Keep step.
7. Compare and undo are available after the run. Restoring an earlier cut creates a new current version and preserves history.
8. Comments remain attached to their original revision, layer, and time context. Do not silently shift them when timing changes.
9. External review links follow the last completed shared version or an explicitly pinned version. The editor's live working preview and an external shared cut are distinct surfaces.
10. Cancellation or failure settles the writer and preserves recoverable checkpoints plus the last valid preview. Explain what completed and offer recovery in chat before releasing the lock; do not leave a corrupt working project or a permanently busy UI.
11. A playback-ready file can be copied directly to the clipboard without requiring an editor visit or review gate. Existing explicit user approval requirements still apply to the action being requested.

## Delivery checklist

Each item should be implemented and verified separately. Do not mark an item complete just because a mockup exists. Fill in the verification entry with the relevant test, demonstrated flow, or review evidence when checking it off.

### A. Runtime and project foundation

- [x] A01 — Declare a shared HyperFrames 0.9.23 pin and compatible component/runtime dependencies for Clippy and clean_video. Verification: both use the same runtime in a clean installation. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] A02 — Establish the shared project/runtime contract without forcing Clippy's engine calls through clean_video. Verification: the agent edits with HyperFrames directly and clean_video previews the same project; a version mismatch fails clearly without silently upgrading. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] A03 — Store editable project snapshots with their media, engine version, curation revision, and rendered artifact. Verification: reopen a saved version without missing sources or assets. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] A04 — Integrate live preview and rendering against the same shared project. Verification: valid source updates refresh the video, scenes, and timeline without a manual upload; completed preview and export agree on frames and audio timing. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] A05 — Make the curated catalog available to the agent through the shared compatibility contract. Verification: accepted items are discoverable; suppressed items are excluded; on-demand suggestions retain their source identity. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] A06 — Consolidate agent and editor into one codebase/folder, preferably the CleanTake repository, with Clippy as the agent and clean_video as the editor. Verification: one documented setup runs both modules against a shared project directory and dependency pin; existing projects remain recoverable. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

### B. Simplify existing clean_video surfaces

- [x] B01 — Remove approval, reviewer, deadline, and overdue controls and their normal notification triggers. Verification: no gate appears in review, edit, share, or export; existing version/history data remains readable. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] B02 — Reduce the inbox to lightweight mentions, replies, and agent-result updates. Verification: each update opens its exact project/version/context and read state persists. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] B03 — Simplify sharing and separate the live working preview from completed shared and pinned versions. Verification: incomplete edits do not replace an external shared cut. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

### C. Shared editor shell

- [x] C01 — Implement Feedback / Edit with agent modes and the project-wide busy interface. Verification: switching preserves context when idle; while Clippy works, playback and chat remain usable but competing project actions are disabled with an explanation. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] C02 — Add scene navigation and the project asset browser. Verification: navigation, upload, filtering, preview, and attaching an asset to a request work without exposing source files. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] C03 — Add a navigable, selectable bottom timeline with readable layers and waveforms. Verification: layer/range selection works; drag and trim persist to source, reject stale writes, respect busy locks, and preserve recovery checkpoints. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] C04 — Integrate preview element picking, zoom, and pan. Verification: selected identity and highlight match the visible element, including nested scenes and transforms. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] C05 — Carry target context into the composer. Verification: scene, layer, time/range, version, and selected assets are visible and removable before submission. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

### D. Feedback and clarification

- [x] D07 — Preserve typed and recorded feedback, drawings, threads, mentions, and lightweight resolution in the new shell. Verification: existing feedback can still be opened and replayed. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] D08 — Support comments and drawings on a specific layer or audio range. Verification: reload and version switching retain the correct target; whole-video comments still work. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] D09 — Add “Try a fix” to feedback. Verification: the request carries the comment, drawing, reviewed frame, range, and exact base version. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] D10 — Implement focused target clarification. Verification: “make the title smaller” with multiple possible titles highlights choices before work; a selected-title request proceeds without redundant confirmation. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] D11 — Allow visual trim instructions without manual edits. Verification: marking a range does not itself change the video; Clippy performs the trim and clean_video shows the resulting duration and scene/timeline change live. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

### E. Live agent work and version control

- [x] E01 — Connect the right-hand conversation to actual Clippy runs, including clarification and mid-run steering. Verification: messages, progress, cancellation, failure, and completion persist across reloads; steering does not start a second writer. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] E02 — Checkpoint before work and apply agent changes to the shared live project. Verification: scene deletion, trimming, and layer edits visibly update clean_video while work runs; incomplete writes never replace a valid preview. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] E03 — Show the active work, live result, completion summary, comparison, and follow-up requests. Verification: the human can understand what Clippy is doing and compare before/after without a mandatory acceptance gate. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] E04 — Save completed versions and implement Undo/Restore. Verification: completion makes the edit current, and a previous checkpoint can be restored without deleting subsequent history. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] E05 — Enforce the single-writer lock and recover it safely. Verification: two tabs or users cannot start conflicting edits; disconnect, cancellation, and failure do not leave the project permanently locked or corrupt. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] E06 — Link edits back to feedback while preserving original anchors. Verification: users can trace comment → agent run → resulting version; the agent does not silently resolve the thread. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

### F. Clippy entry points and delivery

- [x] F01 — Let Clippy create a project that clean_video can open and observe directly. Verification: a project generated outside the web UI opens with its scenes/layers, and further agent edits appear without re-uploading the project or each rendered video. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] F02 — Let Clippy resume the shared project with its feedback and selected context. Verification: the agent edits the exact project shown in clean_video, not an unrelated working copy. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] F03 — Provide simple export of the chosen completed version. Verification: exported picture/audio match that version; an in-progress edit cannot be accidentally exported as complete. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] F04 — Copy the actual rendered video file to the clipboard from supported entry points. Verification: paste into another application works, including generation without an editor visit. Evidence: [verification map](editor-verification.md#checklist-evidence-map).
- [x] F05 — Provide safe reopen/recovery across agent or app restarts. Verification: shared project sources, checkpoints, feedback, completed renders, and the true run/lock state survive or recover. Evidence: [verification map](editor-verification.md#checklist-evidence-map).

## First end-to-end acceptance story

Clippy generates a short film using the shared pinned HyperFrames runtime and its curated catalog. clean_video opens that same project's scenes, source assets, and live preview. A teammate adds a drawing on a title and a range comment on the music. Another person clicks “Try a fix” or speaks to Clippy in the right-hand chat. Clippy clarifies only if necessary, checkpoints the project, and starts work. clean_video shows a busy state and disables competing project actions. The human watches the title change and a scene disappear or shorten while Clippy explains its work in chat. Completion saves a version and unlocks controls without a Keep step. The person compares before/after, restores a previous checkpoint, and exports or copies the chosen completed result. Original comments and version history remain available. A second generation can go directly to clipboard without opening clean_video.

## Deferred scope

- Arbitrary resizing, splitting, keyframe editing, and direct editing of linked or relative-timed clips.
- Advanced property, CSS, variable, shader, motion, audio-effect, and automation controls.
- A full always-visible catalog browser or rejected catalog components.
- Docking, custom workspaces, and broad professional-editor preferences.
- Formal review gates, reviewer assignment, deadlines, and overdue management.
- Mandatory Keep/Discard gates between an instruction and its live result.
- Concurrent independent agent writers or user edits to a project during an active run.
- Multiple engine versions exposed as a user preference or automatic engine upgrades.
- Replacing Clippy's creative workflow with a generic chat assistant.

Real remote team access remains a separate delivery concern: the current app is local-only and its identity selector is not authentication. Keep the project/version collaboration model correct without claiming remote access controls already exist.

## Implementation order

A → B → C → D → E → F. Exercise the first acceptance story as early as possible across the phases. Reuse existing working code where it fits; do not implement the whole checklist before testing the first real edit.
