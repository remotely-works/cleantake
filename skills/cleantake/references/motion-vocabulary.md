# Motion vocabulary

Users describe motion by what they see or feel: "make it pop", "it feels like slides", "the bit where it
zooms into the button". This file turns those words into named moves and shots, so the user can choose and
the agent can build the right thing. Building a move is `motion.md`; timing several moves is
`choreography.md`.

## Naming a described effect

1. Read for the effect the user saw, not their keywords.
2. Answer with the best term first, as `**Term**: one-line meaning`. If two terms are close, add one line
   contrasting them so the user can pick.
3. If nothing below fits, give the nearest term and say it is an approximation, or describe the effect in
   these words ("a word-by-word reveal over a slow push-in").
4. Keep it short. A naming question wants a name. Build only after the user confirms.

## Offering choices

Users choose **what the film shows**: the shot, the pace, the feel. The agent chooses curves, durations, and
offsets. Never offer an easing or a stagger value as a menu item.

- In `/cleantake`, ask a **Visual approach** question in the same round as the length question. Offer the two or
  three packs from `packs.md` that fit, then choose shots from the table below inside that pack, only ones the evidence actually supports: no real-UI walkthrough without captures,
  no before/after without a real before. Give each option a small ASCII preview of its layout.
- In `default-auto`, do not ask. Pick the shot the evidence supports best and record it as an AI choice.
- Record the answer in the brief. A chosen shot is a lock for that film; a new request can change it.
- On revision, translate feedback with the table under "What people say", then confirm the change in the
  user's words before rebuilding.

## Shots

A shot is a reusable composition: what fills the frame and what moves in it. These recur in the films that
worked. Search the curated catalog for the block before hand-authoring:
`$PY "$SKILL/scripts/video_project.py" catalog --query "<shot>"`.

| User label | What it is | Needs | Start from |
|---|---|---|---|
| Before / after, side by side | Old and new state in one frame, same input, same scale, played in sync | A real before and a real after | `comparison-split` |
| Before / after wipe | The new state wipes over the old along a divider | Two captures framed identically | `before-after-wipe`, `iris-reveal` |
| Code change | The edited lines collapse and expand in place, or one line is lit while the rest dims | The real diff | `code-diff`, `code-highlight`, `code-morph` |
| Code becomes the feature | The line that matters lights up, the camera pushes through it, and the product does that thing | The real line and a capture of the feature | `code-highlight` → `browser-device-stage` + `agent-cursor` (`packs.md`) |
| Real product walkthrough | Real UI; the camera pushes in on the detail the narration names; a cursor causes each change | Captures or a faithful rebuild | `agent-cursor`, camera tags |
| Callout on the product | Real UI dims except one region, which carries a short label | One capture, one region that matters | hand-authored mask or `code-highlight` pattern |
| Big number | One measured value counts or lands, then holds still | A real measurement | `mk-progress-stat` |
| Flow of steps | Labelled steps connect A → B → C as the narration walks them | A real sequence | `flowchart` |
| Layers | A system's layers separate with labels, then rejoin | A real architecture | `exploded-stack` |
| Terminal proof | A real command runs and its real output lands | A command that ran | `code-terminal-run`, `terminal-simulator` |
| Conversation | Two speakers, each line tagged with its speaker | Two cast voices | caption styles in the catalog |
| Colour with meaning | The ground colour encodes a state, such as problem dark and fix light | A two-state story | colour flood transition |

## Terms

### Appearing and leaving
- **Fade**: opacity changes; nothing moves.
- **Slide in**: enters from outside the frame or its container.
- **Scale in**: grows from slightly smaller to full size, usually with a fade.
- **Pop in**: scale in with a small overshoot that settles.
- **Reveal**: a clip or mask uncovers the element instead of fading it.
- **Blur in**: starts soft and sharpens as it fades in.
- **Exit**: how an element leaves. It mirrors the way it came in and takes less time.

### Text
- **Word-by-word reveal**: words appear in reading order, a short gap apart.
- **Ink-in**: words change from light grey to full ink without moving.
- **Typewriter**: characters appear one at a time behind a caret.
- **Text morph**: only the characters that change animate to the new value.
- **Number ticker**: digits count or roll to a value. Use tabular figures so the width stays fixed.
- **Highlight sweep**: a band or colour passes over the words being spoken.

### Attention
- **Spotlight**: everything except the subject dims.
- **Callout**: a label or outline attaches to one region of the frame.
- **Cursor action**: a pointer moves to a target and causes the change.
- **Pulse**: one brief scale or brightness change on the thing that just changed. Never a loop.

### Camera
- **Push-in / pull-out**: the frame moves closer to or away from the subject.
- **Pan**: the frame slides across a large surface.
- **Punch-in**: a hard cut to a tighter framing inside the same scene.
- **Reframe**: the camera settles on a new composition of the same stage.
- **Parallax**: layers at different depths move at different speeds.

### Between scenes
- **Hard cut**: the next frame replaces the last with no transition.
- **Match cut**: the cut lands mid-motion, and the movement continues in the next shot.
- **Crossfade**: the old frame fades out while the new one fades in.
- **Carry**: an object from one scene travels into the next and becomes part of it.
- **Object becomes the world**: a card or button grows until its fill is the next scene.
- **Morph**: one shape reshapes into another.
- **Wipe / iris**: a line or circle uncovers the next scene.
- **Colour flood**: the ground changes colour while the subject stays.
- **Whip**: a fast blurred move hands off to the next shot.

### Timing and feel
- **Stagger**: several items start one after another with short offsets.
- **Overlap**: the next move starts before the last one finishes.
- **Hold**: the frame stays still long enough to read or land a point.
- **Beat**: one new thing happening on screen.
- **Ease-out**: fast start, gentle landing. The feel of an arrival.
- **Ease-in-out**: gentle start and landing. The feel of a camera move.
- **Ease-in**: gentle start, fast finish. The feel of leaving or zooming through.
- **Linear**: constant speed. Only for progress, rotation, and marquees.
- **Overshoot / bounce**: passes the target and settles. Playful; rarely right for product UI.
- **Motion blur**: smear along a fast move's path.

## What people say

| They say | They usually mean | Change |
|---|---|---|
| "It feels like slides" | Every scene enters the same way and then holds | Enter scenes through an on-screen object; add a mid-scene beat |
| "It looks generated" | Same fade-up, same curve, everywhere | Vary entrances; cut moves with no purpose |
| "Too busy" | Several things compete for the eye | One lead per beat; remove about a third of the motion |
| "Nothing happens" | Long holds after one entrance | A second beat tied to the narration |
| "Hard to follow" | Motion and narration disagree | Land each lead on the word that names it |
| "I can't read it" | Text moves, is too small, or leaves too early | Land it still; hold 0.5 s + 0.3 s per word |
| "Make it pop" | The key moment lacks emphasis | A spotlight, scale-in, or held number on that one moment |
| "More premium" | Rushed or bouncy motion | Longer landings, no bounce, fewer moves |
| "More energy" | Uniform pace | Shorter shots, contrast between fast moves and holds |
| "Too fast" | Camera moves rush | Slow camera moves, not every tween |
