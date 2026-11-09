# Using the engine

cleantake owns the brief, evidence, casting, batches, and decisions. Hyperframes owns everything that makes
a frame: composition, timing, checks, review sheets, Studio, and rendering. Use the engine's own tools for
its jobs instead of rebuilding them. Command details are in `hyperframes/hyperframes-cli/`; authoring rules
are in `hyperframes/hyperframes/SKILL.md` § Contract. Run every command as `"$HF" <command>`.

## By step

| cleantake step | Engine feature | Use it for |
|---|---|---|
| Evidence | `capture <url> --json` | A website or web app subject: real screens as editable components, not a mock-up |
| Evidence | `transcribe <audio>` | Word times for narration, so each lead lands on its word (`choreography.md`) |
| Concepts | `video_project.py catalog --query "<shot or move>"` (wraps `catalog`) | The shot or move from the curated catalog before writing it by hand (`motion-vocabulary.md`, § Curated catalog) |
| Author | `node "$SKILL/scripts/code_block.mjs" <block.html> --lang <l> --code <file> [--code <file>] --title <path>` | Fill an installed `code-*` block with real code: pinned Shiki tokens, keys matched across states, the real file name |
| Author | `add <block> --dir "$PROJECT" --no-clipboard` | Install a catalog block into the working sources, then edit it in place. Without `--no-clipboard` it overwrites the user's clipboard, which may hold the delivered video |
| Author | `timeline --json` | What plays when, before changing an existing film |
| Author | `history --since mine --who cleantake` | What the user changed in Studio since your last edit; build on it |
| Author | `candidates/<c>.motion.json` | Motion intent that `check` asserts on the seeked timeline (below) |
| Author | `data-motion-blur="on"` | Fast 2D moves, when the concept calls for a filmic smear |
| Author | `media-treatment` | Grades, grain, and blur on footage, never CSS filters |
| Check | `check --json` (run by `render`) | Contract errors and craft warnings: `line_unread`, `dead_stretch`, `text_below_floor`, `first_frame_empty`, contrast, motion |
| Review | `snapshot --review` (run by `render`) | The beat sheet, seam strips, and phone sheet in `out/reviews/<batch>/<c>/` |
| Review | `snapshot --range <a>,<b> --frames 8`, `keyframes --shot` | One move frame by frame, or its real path |
| Review | `snapshot --at <t,…> --against ref.mp4` | Side-by-side frames against a reference film |
| Review | `compare` | Several variants on one labelled sheet |
| Present | `preview` (run by `studio`) | The user watches, inspects layers, and edits in Studio |
| Revise | `preview --context --json --context-fields selection` | The element the user selected in Studio, with its source file and stable `data-hf-id` |
| Render | `render` (run by `render` and `final`) | Read the summary's stage timings when it is slow (`render-performance.md`) |
| Review | `measure events` (run by `render`) | Pacing of the rendered MP4: median and longest still stretch, saved as `<c>-pacing.json` |
| Revise | `diff` (run by `render` for `seal --picture-unchanged-from`) | Frame-by-frame picture comparison of a technical revision with its baseline render; sound is ignored |
| Brief | `measure probe`, `cuts`, `events`, `look`, `curve` (run by `video_project.py reference`) | A reference film as numbers: shot lengths, cuts per minute, still stretches, brightness and warmth, and the closest ease of a chosen move |

## Motion assertions

Write `candidates/<c>.motion.json` beside the candidate. `render`, `final`, and `studio` stage it as the root's
`index.motion.json`, so times are root-timeline seconds and selectors reach into every scene.

```json
{
  "assertions": [
    { "kind": "appearsBy", "selector": "#s2-title", "bySec": 15.0 },
    { "kind": "before", "a": "#s2-title", "b": "#s2-caption" },
    { "kind": "staysInFrame", "selector": "#s2-panel" }
  ]
}
```

- Assert what the choreography promises: each lead visible by its word, leads before their support, and
  panels inside the frame.
- `check` samples the timeline, so leave a few tenths of a second of margin on `appearsBy`.
- A selector that matches nothing fails loudly. Rename assertions when ids change.
- `keepsMoving` fails on any still window longer than two seconds. Use it only on scenes that should never
  hold, not on reading holds.

## Check warnings

`render` prints every warning and saves them to `history/batches/<batch>/<c>-findings.json`. A warning is a
question: fix it, or keep it on purpose and name it in the candidate's `honest_read`. Common ones:

| Warning | Usual fix |
|---|---|
| `text_below_floor` | Reading text under 28 px at 1080: enlarge it, or mark true texture `data-layout-ignore` |
| `line_unread` | A line leaves before 0.5 s + 0.3 s per word: hold it longer or cut words |
| `dead_stretch` | Over 3 s with nothing changing: add a beat tied to the narration, or mark a deliberate hold `data-hold` |
| `contrast_aa_failure` | Text against its real background under 3:1, often in its first frames: start from a readable colour |
| `first_frame_empty` | Frame zero shows no content: the opening title must be readable from the first frame |
| `motion_*` | An assertion failed: fix the entrance under seek, the order, or the frame bounds |

## Curated catalog

`references/catalog.json` labels every item in the engine's catalog: up to ten kept per category (five
captions), and a reason for each suppressed one: a variant, a brand or platform imitation, a banned-default
look, a demo reel, an app micro-interaction, a gimmick, a niche fit, or a weaker version of a kept item.
`video_project.py catalog` searches the engine and shows only kept items, with `--category`, `--pack`, `--portrait` for
9:16 counterparts, and `--json`. Use a suppressed item only when the user names it or asks for alternatives
beyond the kept set (`--all`). When the engine adds items, the command lists them as not yet reviewed; label
them in `catalog.json` before relying on them.

## Overrides of the vendored docs

The vendored engine docs are written for a person working in Hyperframes directly. Where they conflict with
cleantake, cleantake wins. These are the conflicts that exist in v0.9.23:

| Vendored instruction | cleantake rule |
|---|---|
| Run `hyperframes events --skill=<name>` as a usage beacon when a skill starts | Never run it. cleantake runs the engine with `DO_NOT_TRACK=1`, which the engine honours, and keeps project data local. Never run `feedback` or `telemetry enable` either. |
| Relay a `--json` result's `_meta.updateNotice` to the person | Do not relay it to users. cleantake pins the engine in `package-lock.json`; updating is a cleantake release, not a user step. |
| `init`, `skills`, `update`, `upgrade` to install or refresh skills and the CLI | Never in a user's session. `setup.sh` installs the pinned engine; projects come from `video_project.py init`. |
| A film over 15 s gets music and sound by default | Ask before any music (`SKILL.md` § Always). Sound effects follow `production.md`. |
| HeyGen sign-in (`auth status`, `auth login`), voices, catalog music, avatars, credits | Not used. Narration follows `voice.md`; music follows the approval rule and the default track. |
| `cloud render`, `publish`, `lambda`, `cloudrun` | Never. Render locally and deliver files; never upload a film. |
| Storylines, `SPEC.md`, and the storyboard stage | Replaced by the brief and `concepts.json`. The banned defaults in `hyperframes/hyperframes/references/spec.md` still apply to every frame. |
| Search the full registry with `catalog`; report misses with `feedback --search-miss` | Search through `video_project.py catalog`, which hides suppressed items. Never report misses. |
| Offer the HyperFrames desktop app or pass on its Framey line | Present in the browser Studio (`SKILL.md` § 5). Mention the desktop app only if the user asks. |

When the engine is upgraded, diff the new docs for instructions like these and add a row before shipping.
