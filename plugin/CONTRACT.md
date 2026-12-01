# CleanTake contract

CleanTake is complete on its own. Other tools, such as the clean_video editor, may build on the files and
calls below and nothing else. CleanTake never requires any of them.

## Project folder

A film lives in `<projects>/<repo>/<film>/`, where `<projects>` is `CLEANTAKE_PROJECTS`, else `projects` in
`${XDG_CONFIG_HOME:-~/.config}/cleantake/config.json` (written by `setup.sh --projects`), else `~/Cleantake-projects`,
and `<repo>` names the subject repository. `project.json` § `subject` records that repository's path and remote.
CleanTake writes nothing into the subject repository. It owns the film's layout:

| Path | Meaning | Other tools may |
|---|---|---|
| `film.mjs`, `edit/shot-plan.json`, `edit/speech.json`, `edit/speech-cues.json`, `scenes/`, `page/`, `candidates/`, `styles/`, `assets/`, `media/`, `audio/`, `storyboard/` | the working Nanoframes film; `edit/shot-plan.json` and HTML scenes are authoritative | read and edit, under their own lock |
| `project.json` | brief, subject repository, batches, selection | read |
| `history/` | sealed batches, objects and decisions; immutable | read |
| `out/` | renders, boards, review reports, review pages (`out/reviews/<batch>.html`) | read |
| `thumbnails/` | thumbnail scene sources | read |

A tool keeps its own state in its own hidden folder (clean_video uses `.clean-video/`). Edits made by another tool
are ordinary working-source changes; CleanTake seals them into the next batch.

## Brand and brief library

`<projects>/<repo>/templates/<name>/` holds that repository's reusable brand kits and brief templates, shared by
every film about it.

- `template.json`: `{ "schema": 2, "id": "<16 hex>", "kind": "brand" | "brief", "name": "...", "entry": "<file>" }`
- the entry file (`BRAND.md`, `BRIEF.md` or `README.md`) holds the guidance text.
- a brand kit CleanTake can apply also has `look-light.json`, `look-dark.json`, `brand.css` and `assets/`, in the
  format of `skills/cleantake/assets/brands/<name>/`. The library copy wins over the bundled preset.

## Engine

The engine is Nanoframes pinned in `skills/cleantake/package.json` (`jcllobet/nanoframes`). A tool that
compiles, checks, previews or renders a CleanTake film uses the same pinned Nanoframes package (or `NANOFRAMES_DIR`
for local development).

## Editor calls

CleanTake looks for an editor at `CLEAN_VIDEO_URL` (default `http://127.0.0.1:5292`). A connection error means
there is no editor, and CleanTake continues without it. The calls are:

| Call | Purpose |
|---|---|
| `GET /api/editor/capabilities` | `{ "apiVersion": 2, "engine": "nanoframes", "engineVersion": "0.1.0", ... }`; CleanTake uses an editor only when `apiVersion` is 2 and `engine` is `"nanoframes"` |
| `POST /api/editor/projects` `{ directory, name, renderFile?, candidatePlan? }` | register a Nanoframes film folder, optionally switching `edit/shot-plan.json` to a candidate plan and attaching a verified MP4; returns `{ id }` |
| `GET /api/editor/projects/<id>` | the project state, including human comments in `messages` |
| `POST /api/editor/projects/<id>/run` `{ text, mode }` and `POST .../cancel` | start or cancel the editor's own agent |

Changing any of these in a way an existing caller would notice increases `apiVersion`.

Editors advertising `candidatePlan: true` accept `{ plan, previousHash }`. CleanTake supplies the candidate's
serialized `edit/shot-plan.json` and the SHA-256 of the working `edit/shot-plan.json`. The editor checkpoints a
changed plan before attaching the render and verifies its duration against the active timeline.
