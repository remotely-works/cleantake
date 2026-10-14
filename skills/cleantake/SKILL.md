---
name: cleantake
description: "Make a creative video about the current project. Reads the real repository for evidence, offers alternatives to choose from, and renders with Hyperframes. Use for a promo, demo, explainer, launch teaser, feature walkthrough, social short, release note, or 'hazme un vídeo de este proyecto'. Never commits or opens a PR."
license: MIT for cleantake's own files. Hyperframes is Apache-2.0. Brand and font licences are separate.
---

# cleantake

Input: a repository and a request. Output: one or four playable films in `.cleantake/<video-slug>/`, with the
decision that chose between them.

cleantake owns creative direction, evidence, casting, and review. Hyperframes owns timing, seeking, nested
playback, Studio editing, audio mixing, capture, and encoding. Read `references/hyperframes/README.md` before
authoring composition HTML or using an unfamiliar engine command.

`$SKILL` below is this skill's directory, `${CLAUDE_PLUGIN_ROOT}/skills/cleantake` when installed as a plugin.

## 0 · Start from project state

Apply the **first** matching row. Do not evaluate lower rows.

| State | Action |
|---|---|
| No `.cleantake/` project for this request | Fresh creation. Run every step below. |
| A project exists and `project.json` has a `selection` | An **edit of the chosen film**. Keep that parent and its locks. One focused revision. Go to § 5. |
| A project exists, has batches, no selection | **Resume.** Re-present the latest batch from `out/reviews/`; do not re-render what already rendered. |
| A project exists with no batches | The brief and concepts survived an interruption. Continue from § 4. |
| The user asks only to render, check, or open Studio | Do that one operation. Skip intake, evidence, and concepts. |
| The user asks a question about an existing film | Answer it. Change nothing. |

Never delete or restart an existing project to get a cleaner run. Seal a new batch instead; the old one is the
record of what a human already saw.

## Output mode

Stated once, because it governs every step:

| Situation | Candidates |
|---|---|
| A new video | **four** materially different alternatives |
| An explicit "feeling lucky" | **one** |
| Any edit after a human has selected a film | **one** focused revision |
| That edit, when the user asks for variants | four |

One output is never an AI-picked winner from alternatives nobody saw. Keep the user's chosen parent and their
locks; do not reopen a settled selection to fill a four-output template. Output mode is independent of
workflow pace: Checkpoints reviews each stage, Autopilot decides unlocked choices and still stops for music
and final approval.

## Always

- **Never commit, push, branch, or open a PR**, and never touch the subject's application code or unrelated
  working-tree changes.
- **Never print, copy, commit, or execute `.env`.** Load one credential into a child process. Keep secrets,
  customer data, and account dumps out of project source and metadata.
- **Ask before choosing background music**, including in Autopilot. A user-named track or an explicit request
  for the default is approval. Otherwise ask.
- Keep every presented alternative, every sealed batch, and every decision. Those are small. Renders are not
  retained; they rebuild from a sealed batch.
- A brand pack and a theme are **references, not mandatory full-film skins**. White, black, mixed treatments,
  real product UI, and footage are all valid. Only an explicit user lock makes a creative choice mandatory.
  Never treat a reference PDF's page decoration as official brand identity.
- Make plain claims the real system supports. Recorded selections are data capture, not RLHF or a trained model.

## 1 · Setup

```bash
SKILL="${CLAUDE_PLUGIN_ROOT}/skills/cleantake"   # or this skill's directory
bash "$SKILL/scripts/setup.sh"                   # prints HF and PY
```

Node 22+, Python 3.12+, FFmpeg and ffprobe. The engine and GSAP are pinned by `package-lock.json`; never
fetch an unpinned engine. One install serves every video project.

## 2 · Intake

Parse what the user already supplied; never ask twice. Ask anything missing in **one round**: theme, type,
pace, and voice. See `references/video-types.md` and `references/voice.md`. State language, length, and frame
in the brief.

Casting has three independent axes: speaker count, voice direction, and specific voices. Each is automatic or
user-locked, in any combination. Lock two speakers and let the voices vary, or lock one host voice and cast
the rest. Ask only when a request leaves a real conflict. Record the policy and every resolved cast, and tag
automatic choices as AI, not human taste.

Audition from the shared library before generating anything: `$PY "$SKILL/scripts/tts_elevenlabs.py" auditions`
lists every voice already playable on this machine, needs no API key, and costs nothing. Only an uncached
voice is worth a paid call. See `references/voice.md`.

## 3 · Evidence

Read the README, the domain docs, and the real entry points. For a video about a change, inspect both the
working tree and `git diff`, including untracked files; a staged-only or committed-only diff is incomplete.
Run the product when it helps and capture real commands and screens into the project. Never read `.env` as
evidence.

Write a short brief: subject, audience, before-state, three concrete benefits with their evidence, one proof,
the end-card ask, brand/theme/type/language/length/frame, locks, cast policy, music approval, font fallbacks.

```bash
PROJECT=.cleantake/<video-slug>
$PY "$SKILL/scripts/video_project.py" init "$PROJECT" --brief "<brief>"
# --brand <pack under assets/brands/> or --brand-dir <path>, --theme light|dark, --mode lucky,
# --speaker-count 2 --voice-direction conversational --voices locked.json, --font-dir <licensed fonts>
```

Every video lives in `.cleantake/<video-slug>/`. `init` writes a `.gitignore` that keeps source, decisions,
and paid audio while dropping renders and derived files. Layout and rationale:
`references/example-project/README.md`. The starter is wiring only, never a finished concept.

## 4 · Concepts

Four materially different approaches within the locks: payoff-first demonstration, before/after, problem to
proof, a question resolved. Different colours, fonts, or voices alone are not four concepts. Record each one's
hook, payoff, evidence, carried boundaries, and resolved cast in `metadata/concepts.json`.

Then apply an **honest read** to each: shorten setup, bring the message-bearing payoff early, and spread
purposeful motion across the scene instead of one entrance followed by an empty hold. Check reading times and
narration sync. Record what you actually changed in that candidate's `honest_read`. It is a visible creative
note, not stored reasoning.

Copy-check the real screen text and spoken lines before anything renders:

```bash
$PY "$SKILL/scripts/check_copy.py" "$PROJECT/metadata/copy.json" "$PROJECT/audio/a/lines.txt"
```

Extract **every** visible string, not only headlines. Use `--allow` to preserve real identifiers and quoted
code rather than rewriting facts to satisfy a tone default.

## 5 · Author, check, render

**Read `references/anti-patterns.md` first.** Every row there is a real failure that passed a native check.

Author the candidates the mode requires, with seekable timelines and local assets. Nested openings, closings,
and shared scenes go under `compositions/`. Match host, inner composition, and timeline IDs. Search the
Hyperframes catalog for a move before hand-authoring it. Ship fonts, licences, GSAP, speech, and approved
music with the project. HTML timing is authoritative; `project.json` never holds a competing timeline.

```bash
BATCH=$($PY "$SKILL/scripts/video_project.py" seal "$PROJECT" \
  --request "<the actual request>" --concepts "$PROJECT/metadata/concepts.json")
$PY "$SKILL/scripts/video_project.py" render "$PROJECT" --batch "$BATCH" --quality draft --fps 30
```

`seal` freezes the source into a content-addressed store and `render` runs the engine's real `check` on every
candidate before rendering from that frozen manifest. Fix failures in the working sources and seal a new
batch; never edit a sealed one.

Watch every draft and its scene midpoints. Judge motion, brand, type, reading time, sound, captions, and
factual accuracy. Native checks do not prove taste, narration balance, or that the words on screen are right.
Present every finished candidate in `out/reviews/<batch-id>.html` with a plain description of each and **no
recommended winner**.

## 6 · Decide, revise, deliver

```bash
$PY "$SKILL/scripts/video_project.py" decide "$PROJECT" --stage draft --kind select \
  --batch "$BATCH" --candidate b --actor-kind human --reviewer "<id>" --reason "<what they actually said>"
$PY "$SKILL/scripts/video_project.py" studio "$PROJECT" --batch "$BATCH" --candidate b --port <free-port>
```

Record the real response, never an invented reason; write "not supplied" when none was given. A four-output
review offers select, rank, combine parts, reject all, or reroll; a one-output review offers approve, revise,
reject, or request variants. Only actual human responses are human preferences.

Studio opens a separate review copy, so edits there never mutate a sealed batch. Copy approved edits into the
working candidates and seal a focused revision. Technical repairs and metadata changes need no variants.

For an opening-only change, copy the selected parent and change only its nested scene source, then
`seal --scope scene --scene-id opening`. A retiming that shifts the rest of the film is a full revision.

Ask before the final encode. Only the selected candidate needs delivery quality:

```bash
$PY "$SKILL/scripts/video_project.py" final "$PROJECT" --fps 60 --resolution landscape-4k
# portrait-4k for 9:16; omit --resolution to keep the authored canvas
```

Hand over the review page, the history, and the final. Deliver files; never publish, upload, or commit them.

## References

| File | What |
|---|---|
| `references/anti-patterns.md` | **real failures and their corrections. Read before authoring and before presenting.** |
| `references/example-project/README.md` | project layout, what is tracked and why |
| `references/video-projects.md` | batch and decision contracts, every command |
| `references/style.md` | palette, type, layout |
| `references/code-vocabulary.md` | the `code-*` blocks for diffs, typing, highlights, terminals |
| `references/production.md` | motion, words, sound, checks |
| `references/video-types.md` | length, frame, and story shape per type |
| `references/voice.md` + `elevenlabs-voices.json` | providers, casting, speaker maps |
| `references/hyperframes/` | the five engine skills cleantake uses |
| `assets/brands/` | `hindsight`, `notion`, `remotely`; copy one to make another |
| `assets/template.html` | wiring starter, not a finished film |
