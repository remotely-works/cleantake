# Video projects

The contracts behind the commands in `SKILL.md`: what each one records and what it refuses. A video lives in
`$PROJECTS/<repo>/<video-slug>/` (the folder chosen at setup, `~/Cleantake-projects` by default); its layout and what its `.gitignore` keeps are in
`example-project/README.md`. HTML is the only
timing source, and one engine install beside the skill serves every project.

## Output mode

- A new video has one candidate, `a` (`--mode lucky`, also "feeling lucky"). `--mode variants` makes `a`–`d`, and
  only on an explicit request for alternatives.
- After a selection, `seal` defaults to one focused revision under the selected candidate's ID. `seal --mode
  variants` asks for four again.
- One output is not an AI-picked winner. A single review allows approve, revise, reject, or request variants;
  ranking needs two or more presented candidates. Record approval of a sole candidate only when a human gives it.

## Casting policy

`init` takes three independent axes; with no flags all three are automatic. Pass a flag only for a real user
lock:

```bash
$PY "$SKILL/scripts/video_project.py" init "$PROJECT" --brief "<brief>" \
  --speaker-count 2 --voice-direction conversational --voices locked-voices.json
```

`locked-voices.json` maps roles to names or IDs (`{"host": "Caleb"}`) and may lock one role while the others stay
automatic. Resolve a conflict between count and voices with the user before generating. Each candidate records
its resolved `casting.speakers` and `casting.direction`, and `seal` rejects one that breaks a lock. Other locks are
recorded but not machine-checked: confirm in the frames that the film obeys them.

## Concepts

`metadata/concepts.json` has one entry per candidate: `a` by default, the selected ID for an edit, `a`–`d` for
variants. Each entry is a visible creative brief, not hidden reasoning:

```json
{
  "a": {
    "title": "The result first",
    "approach": "Show the finished film before explaining how the brief becomes it.",
    "honest_read": "The payoff appears at 0.4 s; the long setup is cut; each later reveal adds evidence.",
    "shots": ["Real product walkthrough", "Callout on the product", "Big number"],
    "pack": "product",
    "cta": {"kind": "try", "line": "Try it in any repository",
            "target": "/plugin install cleantake --marketplace remotely-works/cleantake", "evidence": "README.md § Install"},
    "casting": {"direction": "conversational", "speakers": {"host": "Darian"}}
  }
}
```

`shots` has one entry per scene (`motion-vocabulary.md`), `pack` comes from `packs.md`, and `cta` from `cta.md`.
`casting` is needed only when there is speech. `filename_title` overrides the title in the delivered file name.
`seal` rejects an entry without `pack`, `shots`, or `cta`. It warns when `candidates/<c>.motion.json` is missing or
an installed block is suppressed or outside the pack. Four variants must differ in what they show and how, not in
colour, font, or voice.

## Batches

`seal` copies every source file once into `history/objects/<xx>/<sha256>` and writes a manifest: the request,
scope, parent, locks, candidates, music approval, one hash per file, and the engine version. A revision that
changes one scene adds one object, not another copy of the project. It never stores `.env*`, `node_modules`,
`.git`, or symlinks, but exclusion is not secret detection: keep credentials and account dumps out of sources.

`render` checks and encodes each candidate from that frozen manifest, never the live working tree. A rerun skips
finished renders and refuses to overwrite an output it did not record; inspect and move such a file yourself.
A sealed batch never changes. Every change, creative or technical, is a new batch whose parent is the current
selection, and a decision needs every candidate rendered and thumbnailed first.

Review notes that change nothing on screen go into the next batch you seal anyway, or into your message to the
user. Never reseal only to edit `honest_read`.

## Picture checks and pacing

- `seal --picture-unchanged-from <batch>` marks a technical revision (loudness, narration level, metadata,
  packaging). `render` compares it with that batch's render frame by frame (SSIM mean 0.995, 5th percentile 0.98,
  worst cell 0.95, same duration and cuts; sound ignored) and blocks thumbnails and review if the picture
  moved. Sheets go to `out/reviews/<batch>/<c>/picture/`.
- After each render, `measure events` writes `<c>-pacing.json` and prints the median and longest still stretch,
  excluding the last 4 s. Over 4 s median or 8 s longest reads as a slideshow.
- `video_project.py reference "$PROJECT" <video> [--name] [--note] [--move START,END,X,Y,W,H]` writes
  `metadata/reference/<name>.json`: frame, pacing, shots, cuts per minute, look, and each measured move's timing
  and closest ease. Later renders print their pacing beside it.

## Decisions

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind select \
  --batch "$BATCH" --candidate b --actor-kind human --reviewer "<id>" --reason "<what they said>"
# --kind rank --ranking b,a,d,c; --kind reject_all or reroll without --candidate
# --kind combine --parts parts.json   {"opening": {"batch_id": "<id>", "candidate_id": "c"}, ...}
```

- Only a human's actual response is `--actor-kind human`. Automatic choices are `ai`, fixtures are `test`. Never
  invent a reviewer or a reason; write "not supplied".
- A ranking can be partial and never selects; use `select` for that. `combine` records which scenes came from
  where; author and render the combined film before anyone selects it.
- For choices made before a batch exists (brief, casting, stills), record what was shown with `--presented
  options.json` and `--kind approve` or `revise`.
- `preferences "$PROJECT"` exports human events as JSONL. It is preference capture, not training, and nothing
  uploads.

## Music

Ask before any background track (`SKILL.md` § Always). The approved default, used only when requested, is
Stargazer by Alien_I_Trust (https://freesound.org/people/Alien_I_Trust/sounds/785736/), verified as CC0 1.0;
check the licence again before a new approval. After the human's choice:

1. Put `{"track": {"title", "creator", "url", "license"}}` in `track-choice.json` and record the approval:
   `decide "$PROJECT" --stage brief --kind approve --context music --presented track-choice.json --actor-kind human
   --reviewer "<id>" --reason "<what they said>"`.
2. Write `metadata/attribution.json`: `{"music": {"title", "creator", "url", "license", "changes"}, "approval":
   {"decision_id": "<that event's ID>"}}`.

`seal` checks that the approval is for this track and adds the attribution to the project README. Put the audio
inside the project, and never embed a Freesound token or an ElevenLabs key.

## Scene-only edits

To change one scene and keep the rest of a selected film, copy the selected parent's entry (into `a`–`d` for
variants) and change only the target scene's `src` (and optional `motion`) under `scenes/` while keeping its duration and start frame unchanged.
`../compositions/alternatives/<scene-id>/<c>.html`. Keep the host ID, duration, root timeline, and other scenes.

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" --scope scene --scene-id opening \
  --request "<actual request>" --concepts "$PROJECT/metadata/concepts.json")
```

`seal` rejects changes outside that one slot. The outputs are full films for context. Changing the slot's length
retimes the rest of the film, so that is a full revision instead.

## Editor and delivery

- `studio` registers the project with clean_video when it answers at `CLEAN_VIDEO_URL` (default
  `http://127.0.0.1:5292`) with `apiVersion` 1. It attaches the candidate's render when the working source still
  matches the batch. Otherwise it opens the review page, or the MP4 before that page exists. Edits made in the
  editor land in the working source; seal them like any other edit.
- `final` renders only the selection, at delivery quality, into `out/final/<delivery-id>/`. It keeps the plain
  encode as `<name>.render.mp4`, replaces exactly the first frame of `<repo>-<video-type>-<title>.mp4` with the
  thumbnail, and writes a receipt linking both hashes and the thumbnail. Earlier deliveries stay.
- Nothing here backs up, uploads, or publishes. Choose durable storage before deleting local copies.
