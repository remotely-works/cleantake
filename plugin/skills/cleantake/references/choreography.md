# Choreography

How several moves in one beat relate: what leads, what follows, what overlaps, and what stays still. One move
on its own is `motion.md`.

Agents choreograph by adding: every child gets an entrance, every entrance gets a delay, and the viewer waits
for the frame to finish assembling. Good choreography mostly cuts moving parts and runs the rest together.
Sequence only when the order means something. In a narrated film, that is almost always the order in which
the narration names things.

## Rules

1. **One entrance per container.** If a panel enters, its contents are already inside it. Never animate a
   card in and then its contents a second later; the viewer watches an empty card in between.
2. **Never use uniform stagger.** Equal delays, distances, and durations move a group like a metronome. Vary
   them by importance.
3. **Land each lead on its word.** The element the narration names arrives on that word or just before it,
   never after. Get word times from `node "$NF" narrate ... --words` + `node "$NF" speech` on the narration
   (`$DOCS/media-use/audio/references/tts-to-captions.md`).
4. **Nothing moves while it must be read.** Movement elsewhere in the frame competes with reading.
5. **Every scene longer than about four seconds has a second beat.** It can be a camera move, a highlight,
   or a value changing, and it is tied to the narration. A deliberate proof hold is allowed; mark it with
   `data-hold`. `check` warns on `dead_stretch`.

## 1 · Cast the elements

List everything that moves in the beat and give each one a role before writing any timing.

| Role | What it is | Treatment |
|---|---|---|
| **Lead** | The one thing the viewer must notice now | Moves first and furthest; holds longest |
| **Support** | Secondary content that follows the lead | Shorter, smaller motion |
| **Decoration** | Labels, dividers, chips, background accents | Fades only, or nothing |
| **Static** | Everything else, including containers whose content animates | Does not animate |

If two elements both want to be the lead, the frame has a hierarchy problem that motion cannot fix. Split the
beat or cut one.

## 2 · Relate each pair

| Relationship | When | Example |
|---|---|---|
| **Together** | Same object or same moment, or the order carries no meaning | A chip leaves and its siblings close the gap |
| **Overlap** | The order means something and both can be visible | A list in narration order |
| **Sequence** | Showing both at once would look broken | Old dense view leaves before the new one arrives |
| **Carry** | The child cannot move on its own | Move the parent; the children travel with it |

- Overlapping moves start the next one when the previous is 30–50% done. Fully sequential looks robotic.
- Make each handoff slightly early so a sequence reads as one gesture, not a queue.
- Order follows importance, not DOM order. Usually they match; check.

## 3 · Stagger

- Words 60–120 ms apart, list items 40–80 ms apart. Stagger only the first few items; the rest arrive with
  the last of them.
- Shrinking gaps, or an eased distribution of delays, read as natural; equal gaps read as mechanical.
- Direction follows reading order, or radiates from the cause, such as the clicked point.

## 4 · Sync secondary motion

- A secondary move hooks onto a moment of the lead: its start, its landing, or its settle. It never gets a
  delay that only looks about right.
- Accents such as a pulse or an underline land with the lead's landing, not after it.
- Scale duration by distance. A large reframe needs a longer move than a small one; reusing one duration makes
  the small move flicker and the large one rush.

## 5 · Seams between scenes

- Enter a new scene through something already on screen where possible: a carry, a morph, an object becoming
  the world, a match cut. The engine's motion reference lists measured transitions; use three to five kinds
  per film, each with a cause.
- Exits are simultaneous, shorter, and simpler than entrances. Do not reverse-stagger a scene out.
- Direction follows the story. Moving forward pushes content left; returning to an earlier idea moves it right.

## 6 · Write the timeline first

Before authoring a scene, write its timeline and check it against the rules above:

| Element | Role | Starts | Duration | Move | Relationship | Narration word |
|---|---|---|---|---|---|---|
| Diff block | Lead | 0.6 s | 0.5 s | lines collapse and expand | — | "removes" |
| File path | Support | 0.6 s | 0.4 s | fade | together with diff | — |
| Scene card | Static | — | — | — | carries the diff | — |

Then list two to five elements you deliberately kept still, each with its reason. Record in the candidate's
`honest_read` what this pass cut or changed, not the full table.

## 7 · Check it

Step through each lead's beat with `node "$NF" sample film.mjs --frames ... --out ...`. A wave and a queue look the
same in your head and different on the frames. Then watch the scene at full speed with the narration and ask
whether each lead lands on its word.
