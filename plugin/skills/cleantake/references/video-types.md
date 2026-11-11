# Video types

The type suggests pacing, frame, voice, and story shape. The user chooses the total video length separately;
that choice overrides the suggested ranges below. One central idea is the default; variants need an explicit request.

## Intake: video length

When the user has not supplied a duration, ask **"How long should the video be?"** in the initial intake round.
Offer exactly four options, with the tool's built-in free-text entry for another duration:

| Option | Total duration |
|---|---|
| 30s | 30 seconds |
| 1min | 60 seconds |
| 2min | 120 seconds |
| 3min | 180 seconds |

Keep length as a separate question. If the tool allows only four questions at once, combine related theme,
type, and pace choices so length, narration, and music each keep their own question. Do not omit length.
Do not add a fifth manual option when the tool already provides the custom-answer row.

Skip this question when the user already stated or chose a duration, including a custom duration or range.
Record it in the brief and constraints. It covers the whole film, including the three-second title/index
opening and closing. Fit the arc and narration to it; do not silently replace it with the type's usual length.

## Type suggestions

| type | suggested length | frame | voice default | subtitles | hit burst |
|---|---|---|---|---|---|
| **Explainer** | 45–75 s | 16:9 · 1920×1080 | yes | yes | none |
| **Before and after** | 20–45 s | 16:9 · 1920×1080 | optional | yes | one, on the reveal |
| **Launch teaser** | 15–25 s | 16:9 · 1920×1080 | no — approved music + sound | no | one, optional |
| **Feature walkthrough** | 30–60 s | 16:9 · 1920×1080 | yes | yes | none |
| **Social short** | 15–30 s | 9:16 · 1080×1920 | optional | burned-in, always | one, optional |

Set Hyperframes' root data-width/data-height to 1920/1080 or 1080/1920. Delivery can supersample with
landscape-4k or portrait-4k. Author the canvas for the intended frame from the start; never crop a 16:9 film.

## Explainer — "here is how it works"

Goal: someone who has never seen the product understands what it does and why they'd want it, in one minute.

Arc (times for ~60 s):
1. **The situation** (0–8 s) — the concrete moment before the product: the messy file, the 12 manual steps, the
   prompt you keep retyping. Shown, not described. One line of narration.
2. **The turn** (8–14 s) — the product enters *through* that situation (the cursor reaches for it; the mess
   becomes its input). Name it once.
3. **Three key things** (14–48 s) — exactly three, each a cause → effect the viewer sees happen in the real
   UI. Each one carries into the next (the result of one is the input of the next). ~10 s each, but vary it.
4. **The proof** (48–55 s) — one real number or real output, held still.
5. **End card** (55–60 s) — name, one line, and the call to action with its real command or URL (`cta.md`).

The three things come from the brief (the skill proposes them from the README and code; the user confirms).

## Before and after — "here is what changed"

Goal: the change itself is the argument. The viewer sees the old state and the new state and needs no claim
about which is better. This is the strongest type when there is a real diff to show, and the weakest when the
"before" has to be staged.

Two modes. Pick by what actually changed, not by which looks nicer.

**Visual**, for anything with a surface: the old screen and the new screen, the slow flow and the fast one, the
cluttered layout and the clean one. Capture both states for real. A reconstructed "before" that never existed
is a lie the viewer can usually feel.

**Diff**, for work with no surface: the function that changed, the query that got an index, the config that
fixed the outage. Show the actual lines. A backend change told only in prose is a slide deck with motion.

Arc (times for ~30 s):
1. **The before, held** (0–6 s) — the old state doing the thing badly. Long enough to register as a real
   problem, not a strawman. One line of narration at most.
2. **The turn** (6–10 s) — the change arrives. In visual mode a wipe, divider, or iris. In diff mode the diff
   lands on the exact lines.
3. **The after, in the same frame** (10–22 s) — the identical task in the new state. Same inputs, same camera,
   same scale. Changing the framing between states hides the comparison instead of making it.
4. **The number** (22–27 s) — what the change actually bought. One measurement, held still. Skip it rather
   than invent it.
5. **End card** (27–30 s) — what shipped, and the call to action to get it (`cta.md`).

The engine ships blocks for both modes. Search the curated catalog before hand-authoring:
`$PY "$SKILL/scripts/video_project.py" catalog --query "..."`,
then `"$HF" add <name> --dir "$PROJECT" --no-clipboard`.

| Mode | Reach for |
|---|---|
| Visual | `before-after-wipe`, `comparison-split`, `iris-reveal` |
| Diff | `code-diff`, `code-morph`, `code-highlight`, `code-scroll` |
| A command as the proof | `code-terminal-run`, `terminal-simulator` |

`references/code-vocabulary.md` covers the `code-*` family in detail, including the rule that matters most:
a film that is all code reads flat, so alternate code beats with a beat showing what the code *does*.

Read the real change for evidence. Inspect the working tree and `git diff` including untracked files, and
quote the actual lines. When variants are requested, candidates differ by what they compare and how they
reveal it, not by swapping the wipe direction.

## Launch teaser — "this exists, and it's good"

Goal: curiosity and a clear name in under 25 s. No explaining.

Arc: hook frame (the single most striking real output) → two or three fast glimpses of it working, carried by one
element → a near-silent hold → name lockup. Shot lengths vary ≥ 4×. Music leads; sound marks the contact moments.

## Feature walkthrough — "here is the new thing"

Goal: an existing user sees one feature (or a release's 2–4 features) in use.

Arc: open on the familiar product UI (so they know where they are) → the cursor goes to the feature → it runs
with real content → the camera closes in on the detail that matters → back out to show it in context → a short
end card ("Available in v2.3", the command, the doc link). Use real screenshots or a faithful reconstruction.

## Social short — "stop the scroll, say one thing"

Goal: one idea, legible on a phone with the sound off.

Arc: the hook is in the first 1.5 s (a result, a before/after, a surprising number) → one demonstration → the
claim in ≤ 7 words → handle or URL. Type is bigger (display 72–96 px at 1080 wide), margins 96 px, subtitles
always burned in, safe area: keep text out of the bottom 280 px and top 200 px (platform UI covers it).

## Anything else

"Tutorial", "comparison", "changelog", "pitch": pick the nearest type above, say which one you're starting from
in the brief, and adjust the arc there. Don't invent a fifth set of rules.
