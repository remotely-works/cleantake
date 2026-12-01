# Taste

Taste is not personal preference. It is a trained eye for what makes a film clearer and better, and it is
applied the whole way through: concept, shots, motion, sound, and review. This file sets the bar. The
procedure for reviewing a rendered film is `nanoframes review` and `$DOCS/workflow.md`.

## Principles

- **Train on good work.** When the user gives a reference film, study why it works before copying anything:
  shot lengths, holds, where the cuts fall, how big the type is. Measure it with `video_project.py reference`
  so those become numbers in the brief, and compare frames side by side with
  `node "$NF" study <ref.mp4>` and `node "$NF" teardown sheet` to compare pacing and framing.
- **Unseen details compound.** Viewers rarely notice any single detail, but together they decide whether the
  film feels made or generated. The list below is where they hide.
- **Cohesion.** Motion matches the subject and the audience. An executive update is crisp and calm, a launch
  teaser is expressive, a PR update is exact and code-first. A playful product may bounce; a dashboard should
  not.
- **Good defaults beat options.** Make the craft calls yourself. Offer the user a few meaningful choices about
  what the film shows (`motion-vocabulary.md`), never a menu of curves.
- **Every move earns its place.** If removing a move loses nothing, remove it. If a film feels busy, remove
  about a third of the motion and keep the moves that lead the eye.
- **Beauty serves the argument.** The frame should make the evidence easier to see, not decorate around it.

## Details that compound

- Cuts land on motion, not on stillness, and the motion continues across the cut.
- Each lead lands on the narration word that names it.
- Titles land and stay still. Nothing moves while it must be read.
- Numbers use tabular figures so counting does not shift the layout.
- One ease family and one spacing grid per film.
- Real UI is sharp: captured at the displayed scale or larger, never upscaled.
- The subject fills enough of the frame. A small object centred in an empty frame is not a shot.
- Code and UI text stay readable at phone width.
- Captions never jump between layouts within a scene.
- The first frame is a finished, readable title, never blank.
- The progress bar moves continuously from the first frame to the last.

## Defaults that look generated

These recurred across our own films. Each passed every native check.

| Tell | Instead |
|---|---|
| Every element fades and slides up on the same curve | A treatment per element type (`motion.md`) |
| A card enters, then its contents enter a second later | One entrance per container (`choreography.md`) |
| One entrance, then several seconds of stillness | A second beat tied to the narration |
| Every scene uses the same layout: headline, card, caption | A shot per scene, chosen by its evidence |
| A large code card holding one line or placeholder text | A diff, highlight, or no card at all |
| A "before" told in prose | A real before, in the same frame as the after |

`references/anti-patterns.md` keeps the list of banned defaults. After each render,
name every default the frames show, from either list or a new one, and fix it.

## Before each review

1. Explicit user locks hold, and each frame makes its message clear.
2. Claims, on-screen copy, and depicted UI are accurate; brand assets are real and licensed; any font fallback
   is stated, never called exact brand typography.
3. The treatment fits the subject and concept. Do not grade it against a mandatory template.
4. Every move and decoration adds meaning; text is readable for as long as it is on screen; narration and
   motion are in sync.
5. Every seam strip shows a composed frame on both sides of each cut: no scene starts empty or fading up from
   nothing, and every line is readable on the phone sheet.
6. Setup is cut and the payoff arrives early.

Keep an observable review for each concept, not hidden model reasoning. Native checks do not replace watching
and listening.

## Reviewing

- Look as a stranger would: once, at full speed, possibly on a phone. Then step through frames.
- Get fresh eyes. When the host can start a subagent, give it only the review sheets and ask for the weakest
  moments.
- Watch motion slowly. `node "$NF" sample film.mjs --frames ...` exposes a queue that looks like a wave at
  full speed, two states overlapping in a crossfade, or a wrong transform origin.
- When presenting a revision, show what changed as one table:

| Before | After | Why |
|---|---|---|
| Card fades in, code fades in 1 s later | Card and code arrive together | One entrance per container |
| Every scene enters with a fade-up | The diff scene opens on `code-diff` | The change is the argument |
