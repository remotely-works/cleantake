# Video projects

One logical video lives under `.cleantake/<video-slug>/` in the subject's repository. A batch contains one or
four candidate entries, not separate installations. cleantake orchestrates concepts, locks, casting, review,
and preferences; Hyperframes owns the render runtime. HTML is the only authoritative timing source.

## Layout

```text
.cleantake/<video-slug>/
  .gitignore, hyperframes.json, README.md, project.json
  index.html                       editable working composition
  candidates/{a,b,c,d}.html        only the entries required by the batch mode
  compositions/shared/             shared scenes
  compositions/alternatives/opening/{a,b,c,d}.html
  styles/brand.css
  audio/<candidate>/{raw/*.mp3,*.wav,speakers.json}
  captions/  media/{product,proof}/  assets/{fonts,vendor}/
  metadata/{brand.json,casting.json,attribution.json,concepts.json,copy.json,casts/}
  thumbnails/<candidate>/{index.html,assets/}  authored after watching the rendered film
  history/objects/<xx>/<sha256>    every source file, stored once, shared by all batches
  history/batches/<batch-id>/      manifest, checks, render receipts
  history/decisions/<decision-id>.json
  out/{previews,scenes,reviews,studio,final}/
```

There is no `package.json` or `node_modules` per project: one engine install beside the skill serves them all.
Folders beyond the starter are created as needed. These are cleantake conventions, not mandatory Hyperframes
structure. Native composition IDs and registered timelines do not count as creative alternatives.

`init` writes a `.gitignore` that tracks source, sealed batches, decisions, paid narration, and captured
media, and ignores renders, derived WAVs, fonts, and vendored GSAP. The reasoning is in
`example-project/README.md`. Never delete a decision or an authored source; renders are build output.

## Output mode

- New projects default to one candidate, `a`, using the existing `lucky` mode.
- `init --mode variants` creates four candidates only for an explicit variants request.
- `init --mode lucky` and "feeling lucky" remain compatible aliases for the single-video default.
- After selection, `seal` defaults to `lucky`: one focused revision using the selected candidate ID.
- `seal --mode variants` explicitly requests four candidates, even after selection.
- `seal --mode lucky` can switch an unselected creation to one candidate `a`.
- Choosing how many videos to make does not change the review steps, casting, or scope of an edit.
- A one-output generation is not an AI-selected winner from unseen alternatives.

The project stores its creation `output_mode`; each new batch freezes its effective `output_mode`. Historical
batches remain valid: their candidate set defines what must render and be presented. A single review permits
approval, revision, rejection, or a request for variants. Ranking requires at least two presented candidates.
Record approval of the sole candidate as the actual human selection; do not select it merely because it exists.

## Casting policy

`init` accepts three independent automatic/locked axes. With no flags all three are automatic. Example:

```bash
$PY "$SKILL/scripts/video_project.py" init .cleantake/demo \
  --brand remotely --brief "Explain the real workflow" \
  --speaker-count 2 --voice-direction conversational --voices locked-voices.json
```

`locked-voices.json` is a role-to-name/ID object, e.g. `{"host":"Caleb"}`. It may lock only one role while the
remaining voices stay automatic. A speaker count is not a narration provider selection; a silent film has no
speech tracks. If voices/count conflict, resolve that with the user before generation. The policy records:

```json
{
  "speaker_count": {"mode":"locked", "value":2},
  "direction": {"mode":"auto", "value":null},
  "voices": {"mode":"locked", "value":{"host":"Caleb"}}
}
```

Each candidate resolves `casting.speakers` and `casting.direction`. Seal rejects violations of these locks.
It records other locked constraints too; the agent must check their actual meaning in the film. A metadata
validator cannot prove that the visuals obey a brand, message, or camera-direction constraint.

## Candidate descriptions

By default, `metadata/concepts.json` contains only `a`; a selected edit contains only its selected candidate
ID. Explicit variants contain exactly `a`, `b`, `c`, and `d`. Each has a title, an approach,
short honest-read review, a `pack` (`packs.md`), a `shots` list with one shot per scene
(`motion-vocabulary.md`), a `cta` (`cta.md`), and cast when speech is used. `seal` rejects a candidate missing `pack`, `shots`, or `cta`; it warns when
`candidates/<c>.motion.json` is absent and when an installed catalog block is suppressed or outside the pack. This is a visible creative brief, not hidden reasoning.

The following example is for explicitly requested variants; the default needs only one entry.

```json
{
  "a": {
    "title":"The result first",
    "approach":"Show four finished alternatives before explaining how the brief becomes them.",
    "honest_read":"The payoff appears at 0.4s; remove the long setup; each later reveal adds evidence.",
    "shots":["Real product walkthrough","Callout on the product","Big number"],
    "pack":"product",
    "cta":{"kind":"try","line":"Try it in any repository","target":"/plugin install cleantake --marketplace remotely-works/cleantake","evidence":"README.md § Install"},
    "casting":{"direction":"conversational", "speakers":{"host":"Caleb","guest":"Maisie"}}
  },
  "b": {
    "title":"Before and after",
    "approach":"Contrast a single take with a four-way review and selection.",
    "honest_read":"Show the difference before the feature names.",
    "shots":["Before / after, side by side","Big number"],
    "pack":"product",
    "cta":{"kind":"try","line":"Try it in any repository","target":"/plugin install cleantake --marketplace remotely-works/cleantake","evidence":"README.md § Install"},
    "casting":{"direction":"conversational", "speakers":{"host":"Caleb","guest":"Maisie"}}
  },
  "c": {
    "title":"Follow a revision",
    "approach":"Change one opening while the rest of the selected film stays fixed.",
    "honest_read":"The unchanged film gives immediate context for the opening choice.",
    "shots":["Real product walkthrough","Flow of steps"],
    "pack":"product",
    "cta":{"kind":"try","line":"Try it in any repository","target":"/plugin install cleantake --marketplace remotely-works/cleantake","evidence":"README.md § Install"},
    "casting":{"direction":"conversational", "speakers":{"host":"Caleb","guest":"Maisie"}}
  },
  "d": {
    "title":"A question and proof",
    "approach":"A teammate asks for a change; the demonstration answers with actual outputs.",
    "honest_read":"Keep the question short and spend the time on visible proof.",
    "shots":["Conversation","Terminal proof"],
    "pack":"product",
    "cta":{"kind":"try","line":"Try it in any repository","target":"/plugin install cleantake --marketplace remotely-works/cleantake","evidence":"README.md § Install"},
    "casting":{"direction":"conversational", "speakers":{"host":"Caleb","guest":"Maisie"}}
  }
}
```

These are example ideas, not a reusable four-template formula. An agent and the reviewer must judge whether
all four are materially distinct. Different approach strings alone cannot prove creative quality.

## Frozen batches

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" \
  --request "<actual request>" --concepts "$PROJECT/metadata/concepts.json")
$PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --quality draft --fps 30
```

Each batch manifest records the request/scope, selected parent revision, locks, resolved candidates, music
approval, a SHA-256 per source file, a digest over the whole manifest, and engine/dependency versions.

**The manifest is the archive.** Every source file is copied into `history/objects/<xx>/<sha256>` once and
referenced by hash from then on. Narration and captured media are byte-identical across revisions, so a
re-seal after a scene change adds one object rather than another full copy of the project. Restoring a batch
rebuilds its exact tree from the manifest and verifies both the manifest digest and every object.

The tool snapshots a fixed allowlist, excluding node_modules, .git, .hyperframes, and every `.env*` path. It
rejects source symlinks. Do not put credentials, arbitrary account responses, or hidden model traces in source
files or metadata; exclusion rules are not secret detection.

Each candidate has a browser check and a playable MP4 with hashes, fps, dimensions, duration, and audio-stream
count. After rendering, the agent completes the required creative thumbnail pass in `thumbnails.md`, using
`video_project.py thumbnail`. This freezes post-render thumbnail sources separately, exports a matching JPG,
and packages `<repo>-<video-type>-<title>.mp4` with that image as the first frame. The review uses packaged videos
and completes only when every candidate has a thumbnail. Original renders remain unchanged; selection pins
both originals and presented packages. Rendering checks and encodes the same rebased temporary index, not the live working tree. A rerun skips
unchanged, completed renders and resumes the missing ones only with the original fps and quality. It refuses
to overwrite an existing unrecorded output: inspect and move it aside yourself first. Frozen batches are
append-only through this CLI; manual filesystem edits can still corrupt them. Restore corrupt objects or
outputs instead of silently replacing what a reviewer saw.

A new creative revision is a new batch with the current selection as parent. Do not mutate or reseal the old
ID. Every candidate in the batch must have a rendered film and thumbnail before a draft decision is recorded. The CLI rejects selections
and rankings for candidates that were not presented. A one-output batch still needs actual human approval.

## Decisions

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind select \
  --batch "$BATCH" --candidate b --actor-kind human --reviewer reviewer-1 --reason "Keep the shorter setup"
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind rank \
  --batch "$BATCH" --ranking b,a,d,c --actor-kind human --reviewer reviewer-1 --reason "<actual response>"
# Same options with --kind reject_all or --kind reroll, without --candidate/--ranking.
```

A partial ranking is allowed. Unranked candidates are not assumed worse. Rank does not silently select a
winner. Use `select` for the actual selection. For a combination, supply a parts file:

```json
{"opening":{"batch_id":"<id>","candidate_id":"c"},"closing":{"batch_id":"<id>","candidate_id":"a"}}
```

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind combine \
  --batch "$BATCH" --parts parts.json --actor-kind human --reviewer reviewer-1 --reason "<actual response>"
```

This records scene provenance; it does not pretend an unrendered combination is a selected final. Author
and verify the combined revision. Use `--actor-kind ai` for automatic decisions, and `test` for fixtures.
Do not label an AI ranking as human taste or invent a reviewer identity/reason.

Record earlier human choices (brief, concept, casting, storyboard, stills, final) with `--presented options.json`
instead of a batch, using `--kind approve` or `revise`. This JSON contains exactly what was shown: option
IDs/descriptions and hashes/paths for audio, stills, scripts, or other artifacts. The event also gets a source
snapshot. All events retain their stage, actor, context, request, constraints, presentation, choice, and reason.

```bash
$PY "$SKILL/scripts/video_project.py" preferences "$PROJECT" > /path/to/approved-local-export.jsonl
```

Only human events are exported. Batch events include all presented candidate descriptions and original artifact
references. The export is not self-contained media: keep the project archives and renders with it. This is
preference capture, not training or RLHF. Consent, anonymisation, dataset validation, pair construction,
evaluation, training, and model deployment are future work. Nothing uploads automatically.

## Music

Ask before selecting a background track. The approved default is used **only when requested**:
Stargazer by Alien_I_Trust, https://freesound.org/people/Alien_I_Trust/sounds/785736/, currently verified as CC0 1.0
(https://creativecommons.org/publicdomain/zero/1.0/). Verify the current licence before a new approval. After the actual human choice, put that track's title, creator,
url, and license in `track-choice.json` as `{"track":{...}}`. Record the actual approval:

```bash
MUSIC_DECISION=$($PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage brief --kind approve \
  --context music --presented track-choice.json --actor-kind human --reviewer reviewer-1 --reason "<actual response>")
```

Approval must match this specific track, not an unrelated casting or concept decision. Then write:

```json
{
  "music":{"title":"Stargazer","creator":"Alien_I_Trust","url":"https://freesound.org/people/Alien_I_Trust/sounds/785736/","license":"CC0 1.0","changes":"Trimmed and faded"},
  "approval":{"decision_id":"<actual human approval event ID>"}
}
```

Use the same fields for another user-chosen track with its real licence. Seal checks the approval event and
adds actual attribution to the project's README. Put the audio inside the project; align, gain, fades, and
ducking follow the installed Hyperframes audio contract. Never embed a Freesound token or ElevenLabs key.

## Scene-only batches

For the default focused edit, use the selected parent's candidate ID and a one-entry concepts JSON. For explicit
variants, copy the selected parent's entry into all four working entries. Change only the requested host's
`data-composition-src` to `../compositions/alternatives/<scene-id>/{a,b,c,d}.html`. Keep the host ID, duration,
root timeline, other scenes, and existing assets unchanged. Add new local assets for the replacements as needed.

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" --scope scene --scene-id opening \
  --request "Four opening alternatives, leave the rest unchanged" --concepts "$PROJECT/metadata/concepts.json")
$PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --fps 30
```

The tool checks against the frozen selected parent. It rejects entry changes outside the one nested slot and
changes to existing unrelated files. Its one or four outputs are full-film contextual previews, not isolated
snippets. To change the slot length and retime the rest, request a full-video batch. A scene selection becomes
the next full-film parent, with the original parent retained in its batch manifest.

## Pacing, picture checks, and reference films

After each render, `measure events` on the MP4 writes `history/batches/<batch>/<c>-pacing.json` and prints the
median and longest still stretch, excluding the last 4 s. Over 4 s median or 8 s longest is reported as a
slideshow. When `metadata/reference/*.json` exists, the film's shot length and cut rate print beside each
reference's.

`seal --picture-unchanged-from <batch>` marks a technical revision. `render` runs `diff` between that batch's
render of the same candidate and the new one, requires SSIM mean 0.995, 5th percentile 0.98, and worst-cell
0.95 with matching duration and cuts, and ignores sound. The result is stored in the render receipt; a failed
check blocks thumbnails and review. Comparison sheets go to `out/reviews/<batch>/<c>/picture/`.

`video_project.py reference "$PROJECT" <video> [--name] [--note] [--move START,END,X,Y,W,H ...]` writes
`metadata/reference/<name>.json`: the frame, pacing, shots, cuts per minute, look, and each measured move's
timing and closest GSAP ease. The video stays where it is; the record keeps its path and SHA-256.

## Check findings, review sheets, and motion assertions

`render` stages each candidate as the engine's root `index.html` and copies `candidates/<c>.motion.json`, when
present, to `index.motion.json`, so `check` asserts its motion intent in root-timeline seconds. Every check
warning or error is saved to `history/batches/<batch>/<c>-findings.json` and printed. After each render, the
engine's `snapshot --review` writes the beat sheet, seam strips, and phone sheet to `out/reviews/<batch>/<c>/`.

## Studio and delivery

```bash
$PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate b
$PY "$SKILL/scripts/video_project.py" final "$PROJECT" --fps 60 --resolution landscape-4k
```

Studio runs from `out/studio/<delivery-name>-<batch-suffix>/`, separate from immutable archives, and uses HTML
timing. `studio` opens the browser (`--no-open` to skip), verifies the server answers, and prints the
`#project/<name>` URL. Studio stamps `data-hf-id` attributes on the HTML it opens; `studio --changes` ignores
them and lists only real edits against the sealed batch, flagging root edits that belong in
`candidates/<c>.html`. Copy approved edits back into working candidates and seal another creative batch; no
tool overwrites edits from a metadata timeline. Stop the server with `studio --stop`.
Final renders only the recorded selection, in delivery quality, to a new timestamped path. It then captures
the selected frozen thumbnail source at delivery size and writes a matching JPG beside the MP4. The delivery
MP4 replaces exactly its first frame with that image, without changing duration or audio timing. The original
encode stays in `<name>.render.mp4`; deliver `<repo>-<video-type>-<title>.mp4`.
Each delivery has its own folder under `out/final/<delivery-id>/`, so revisions keep their earlier files. The receipt records
original and packaged hashes, the first-frame treatment, and thumbnail provenance. Omit resolution to use the authored canvas; use
portrait-4k for a portrait composition. Do not encode a long final without approval. Existing batches without
thumbnails must finish the post-render pass before review, selection, or final delivery.

Keep sources, every presented MP4, decisions, casts, licences, and dependency locks. They are not ignored
by default in this repo. This does not configure a backup service or Git LFS. Choose durable storage separately
before deleting local copies; never automatically publish private films or preference records.
