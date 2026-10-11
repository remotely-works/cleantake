# Video types

The type sets the defaults: length, frame, voice, how the story is shaped. The user can override any of them at
the brief checkpoint. Concepts (onetake §2) are still three different central ideas; the type only shapes the arc.

| type | length | frame | voice default | subtitles | hit burst | onetake reading |
|---|---|---|---|---|---|---|
| **Explainer** | 45–75 s | 16:9 · 1920×1080 | yes | yes | none | `product-demo.md`, `rhythm.md` |
| **Launch teaser** | 15–25 s | 16:9 · 1920×1080 | no — music + sound | no | one, optional | `rhythm.md`, `composition.md`, a case |
| **Feature walkthrough** | 30–60 s | 16:9 · 1920×1080 | yes | yes | none | `product-demo.md` (the replica) |
| **Social short** | 15–30 s | 9:16 · 1080×1920 | optional | burned-in, always | one, optional | `rhythm.md`, `product-demo.md` legibility |

Render sizes: 16:9 is onetake's default. 9:16 is `render.py --width 1080 --height 1920` (draft) and the same with
`--final` (it doubles to 2160×3840). Author the comp at that CSS size from the start; never crop a 16:9 film.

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
5. **End card** (55–60 s) — name, one line, where to get it.

The three things come from the brief (the skill proposes them from the README and code; the user confirms).

## Launch teaser — "this exists, and it's good"

Goal: curiosity and a clear name in under 25 s. No explaining.

Arc: hook frame (the single most striking real output) → two or three fast glimpses of it working, carried by one
element → a near-silent hold → name lockup. Shot lengths vary ≥ 4×. Music leads; sound marks the contact moments.

## Feature walkthrough — "here is the new thing"

Goal: an existing user sees one feature (or a release's 2–4 features) in use.

Arc: open on the familiar product UI (so they know where they are) → the cursor goes to the feature → it runs
with real content → the camera closes in on the detail that matters → back out to show it in context → a short
end card ("Available in v2.3", the command, the doc link). The UI is rebuilt from screenshots (onetake §4).

## Social short — "stop the scroll, say one thing"

Goal: one idea, legible on a phone with the sound off.

Arc: the hook is in the first 1.5 s (a result, a before/after, a surprising number) → one demonstration → the
claim in ≤ 7 words → handle or URL. Type is bigger (display 72–96 px at 1080 wide), margins 96 px, subtitles
always burned in, safe area: keep text out of the bottom 280 px and top 200 px (platform UI covers it).

## Anything else

"Tutorial", "comparison", "changelog", "pitch": pick the nearest type above, say which one you're starting from
in the brief, and adjust the arc there. Don't invent a fifth set of rules.
