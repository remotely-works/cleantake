# Video types

The type suggests pacing, frame, voice, and story shape. The user chooses the total video length separately;
that choice overrides the suggested ranges below. One central idea is the default; variants need an explicit request.

## Length

The user's length wins over the suggestions below and covers the whole film, including the three-second
opening and the end card. In `/cleantake`, ask it as its own question (30s · 1min · 2min · 3min, plus the tool's
free-text row) unless the user already gave one. Fit the arc and the narration to it.

A stated length is a target, not an exact duration. Any finished length within one sixth of the target,
either way, is on target, and the margin is never more than 15 s:

| Target | Accepted range |
|---|---|
| 30s | 25–35 s |
| 1min | 50–70 s |
| 2min | 1:45–2:15 |
| 3min | 2:45–3:15 |

Use the range to keep copy that works and to make edits without padding or cutting to hit the exact number.
Do not stretch holds or squeeze narration only to move toward the target. Hold an exact length only when the
user asks for one, for example "exactly 30s" or a fixed slot length.

## Type suggestions

| type | suggested length | frame | voice default | subtitles | hit burst |
|---|---|---|---|---|---|
| **Explainer** | 45–75 s | 16:9 · 1920×1080 | yes | yes | none |
| **Before and after** | 20–45 s | 16:9 · 1920×1080 | optional | yes | one, on the reveal |
| **Launch teaser** | 15–25 s | 16:9 · 1920×1080 | no — approved music + sound | no | one, optional |
| **Feature walkthrough** | 30–60 s | 16:9 · 1920×1080 | yes | yes | none |
| **Social short** | 15–30 s | 9:16 · 1080×1920 | optional | burned-in, always | one, optional |

Set `edit/shot-plan.json` `size` to `[1920, 1080]` (or `[1080, 1920]` for portrait) at `30 fps`. Delivery supersamples to 4K with `--resolution landscape-4k` (`--scale 2` → `3840×2160`).
landscape-4k or portrait-4k. Author the canvas for the intended frame from the start; never crop a 16:9 film.

## Explainer — "here is how it works"

Goal: someone who has never seen the product understands what it does and why they'd want it, in one minute.

Arc (times for ~60 s, after the three-second opening in `opening.md`):
1. **The situation** (3–10 s) — the concrete moment before the product: the messy file, the 12 manual steps, the
   prompt you keep retyping. Shown, not described. One line of narration.
2. **The turn** (10–15 s) — the product enters *through* that situation (the cursor reaches for it; the mess
   becomes its input). Name it once.
3. **Three key things** (15–48 s) — exactly three, each a cause → effect the viewer sees happen in the real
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

The before is what the change replaces (for a PR, its base), not an earlier commit on the same branch. Never show something as removed that the base never had.

Arc, at 30 s and at 60 s:

| Beat | 30 s | 60 s | What it shows |
|---|---|---|---|
| **The before, held** | 0–6 s | 3–12 s | The old state doing the thing badly, long enough to read as a real problem. One line of narration at most. |
| **The turn** | 6–10 s | 12–17 s | The change arrives: a wipe, divider, or iris in visual mode; the diff landing on the exact lines in diff mode. |
| **The after, in the same frame** | 10–22 s | 17–42 s | The same task in the new state: same inputs, camera, and scale. At 60 s, give each benefit its own after-beat, and show what the change does, not only its code (`code-vocabulary.md`). |
| **The number** | 22–27 s | 42–52 s | What the change bought, as one measurement or one real passing run, held still. Skip it rather than invent it. |
| **End card** | 27–30 s | 52–60 s | What shipped, and the call to action to get it (`cta.md`). |

At 60 s the first three seconds are the opening title and index (`opening.md`). For another length in the
accepted range, scale the beats to the film's actual duration.

| Mode | Reach for |
|---|---|
| Visual | `before-after-wipe`, `comparison-split`, `iris-reveal` |
| Diff | `code-diff`, `code-morph`, `code-highlight`, `code-scroll` (`code-vocabulary.md`) |
| A command as the proof | `code-terminal-run`, `terminal-simulator` |

Read the real change: the working tree and `git diff` against the base, including untracked files, and quote
the actual lines. Variants differ by what they compare and how they reveal it, not by the wipe direction.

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
