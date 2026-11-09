# Building a move

How to decide and build one animation in a film. The engine's measured defaults for eases, titles, cuts,
holds, and transitions are in `hyperframes/hyperframes/references/motion.md`; read it before authoring
motion. This file covers the decisions that come first. Several moves in one beat are `choreography.md`.

A viewer watches a film once, at full speed, without controlling it. Motion is the main way to direct their
eye without words, so every move must point at something. Two failures, the first worse:

1. Moving something that should simply be there.
2. Moving the right thing with the wrong ingredients: an arrival that eases in, a scale from zero, the same
   fade-up on every element.

## 1 · Should it move?

Move an element only for one of these purposes. Name the purpose before writing the tween.

| Purpose | Example |
|---|---|
| **Direct attention** | The region the narration names now lights up |
| **Cause and effect** | The cursor clicks; the result appears from the clicked point |
| **Show a change** | The old value becomes the new value in place |
| **Keep identity** | The same card travels into the next scene instead of being redrawn |
| **Land the proof** | The measured number arrives, then holds still |
| **Pace** | A cut or move on a narration break so the film breathes |

No purpose means no move: the element arrives with its container, or is on screen from the scene's start.
Decoration (dividers, labels, background shapes) fades at most. Text and data the viewer is reading do not
move while they are read.

## 2 · Mechanism

- Search the curated catalog for the move first: `$PY "$SKILL/scripts/video_project.py" catalog --query "<move>"`. A block that fits beats a
  hand-written tween.
- Otherwise write one GSAP tween on the scene's paused, registered timeline. One move is one tween.
- Other runtimes are allowed only as `hyperframes/hyperframes/references/runtimes.md` describes. Never use CSS
  transitions, clocks, or `requestAnimationFrame`; they do not seek, so preview and render disagree.

## 3 · Properties

- Prefer `transform` (`x`, `y`, `scale`, `rotation`) and `opacity`.
- Use `clip-path` or a mask for reveals and wipes. Use small `blur()` values to soften a fast move or a swap.
- Avoid animating `width`, `height`, `top`, `left`, `margin`, and `padding`. They re-run layout every frame,
  push neighbours around, and slow capture. Scale or translate instead.
- Never scale from `0`. Objects start from about `0.9`–`0.97` with opacity `0`; nothing on screen appears
  from nothing.
- Put `transform-origin` at the cause: a panel grows from the button that opened it, a zoom heads toward the
  clicked point. Free-standing centred elements keep a centred origin.
- Percentage translations move by the element's own size, which survives copy and layout changes.

## 4 · Ease and duration

Choose the ease by role. Exact curves and timings are in the engine's motion reference.

| Role | Ease |
|---|---|
| Arrival | long-tailed ease-out (`power3.out`, `power4.out`, `expo.out`) |
| On-screen move, camera, colour change | ease-in-out (`power2.inOut`) |
| Exit, zoom through | ease-in (`power3.in`) |
| Progress, rotation, constant speed | `none` |

- Never ease-in an arrival. It hides the start of the motion, which is the part the viewer is watching.
- Film timing is not interface timing. Nobody waits to click, so arrivals can take longer than a UI would
  allow. Calm product moves often take 0.35–0.7 s; camera moves and expressive moments can run longer.
- Exits are shorter than entrances and leave the way the element came in.
- Overshoot only where the subject is playful, and only on position or size. Opacity and colour never bounce.
- One ease family per film. Mixing a snappy ease-out container with a slow ease-in-out child reads as two
  objects.

## 5 · Variety

The same entrance on every element is the clearest sign of a generated film. Within one film:

- Give each kind of element its own treatment: titles ink in or reveal word by word, product UI pushes in,
  numbers tick, decoration fades.
- Land a title, then keep it still. Move the camera or the next element instead.
- Change the entrance between scenes when the scenes do different jobs.

## 6 · Check it

- `hyperframes keyframes --shot motion.png --selector '#id'` draws a move's real path over time.
- `hyperframes snapshot --range <start>,<end> --frames 8` steps through a move frame by frame.
- A `<name>.motion.json` beside a composition makes `check` assert intent: `appearsBy`, `before`,
  `staysInFrame`, `keepsMoving`.

## Never ship

| Never | Instead |
|---|---|
| A fade and slide-up on every element | A treatment per element type, chosen by purpose |
| The same ease and duration everywhere | Ease by role; vary duration by distance and importance |
| A move with no nameable purpose | The element arrives with its container |
| A scale from `0` | `0.9`–`0.97` with opacity `0` |
| An ease-in arrival | A long-tailed ease-out |
| Text that moves while it is read | Land it, then hold it still |
| Animated layout properties | `transform`, `opacity`, `clip-path` |
| CSS transitions or clock-driven motion | A tween on the registered timeline |
