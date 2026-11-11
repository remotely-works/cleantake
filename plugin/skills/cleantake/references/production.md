# Shared video production guidance

Motion, words, sound, and the checks before each review. The visual side (palette, type, layout) is `style.md`.
A brand pack replaces that palette and type: read `../assets/brands/<name>/README.md` when one is selected.

**A brand pack and theme are starting points, not mandatory full-film skins.** The concept, subject, and user choices determine what to show. White, black, mixed light/dark scenes, real product UI, footage, illustrations, and other suitable treatments are allowed. Do not turn a PDF's page decoration into an official brand requirement. Keep actual logos accurate; use licensed assets and readable text. Only explicit user locks make a creative choice mandatory.

The suggestions below describe a useful calm starting style. Adapt them when another treatment serves the story. Brand selection does not change the subject, casting options, review workflow, workspace, or render engine.

## Opening and progress bar

Follow `opening.md` for the title/index and `progress.md` for the bar. Reserve `0–3s` for the title and a quick index.
Keep a clearly visible 6px visual progress bar (on a 1080p canvas) pinned to the absolute bottom edge, with no numbers, labels, clock, or
footer panel. It fills continuously from left to right, empty to full, over the authored duration. Remotely uses its
purple accent; other brands use a contrasting, suitable colour. Keep it in the seekable composition, not a
post-render overlay. Existing presented videos stay unchanged unless a revision is requested.

## Motion

- Build each move with `motion.md`, time several moves with `choreography.md`, and name shots with `motion-vocabulary.md`. The engine's measured eases, holds, and transitions are in `hyperframes/hyperframes/references/motion.md`.
- Search the curated catalog (`video_project.py catalog`) for the intended move before writing motion. Word reveals, type-on, cause-and-effect UI changes, and a camera that leads and settles are useful options, not the only permitted moves.
- Use seekable timelines and deterministic media (`render-performance.md`).
- Calm UI moves often take 0.35–0.7 s with little overshoot. More expressive motion is valid when it explains the subject or matches the requested concept. Follow the installed animation contract, not the historical onetake `CALM` API.
- A cursor should cause an action or direct attention. Use continuity, varied shot lengths, and reading holds when they help; not every cut needs a carried element.
- Do not add effects merely to fill time. There is no blanket ban on 3D, particles, gradients, texture, or other visual material. Preserve such material when it belongs to the real product, footage, or a deliberate creative choice.

## Words

- Prefer short lines and one idea at a time. Nine words per line at 16:9, or seven at 9:16, are reading guides, not limits on captured UI or meaningful longer text.
- Use concrete verbs and real numbers. Do not make unsupported claims.
- Run `scripts/check_copy.py` on authored screen copy and narration. Review warnings in context. Preserve accurate quoted UI and code rather than rewriting them to match a tone template.
- Conversational present-tense narration is a useful default. Choose another voice direction when the concept needs it.
- The end card identifies the subject and carries the film's one call to action, with its real command or URL (`cta.md`). A Remotely brand reference is not a reason to make the subject Remotely.

## Sound

- Sound should support the story and leave speech clear. Quiet contact sounds are one option, not a required palette. Use licensed local assets.
- **Always ask before selecting background music**, including in `default-auto`. A user-chosen track or explicit request for the default is approval; otherwise ask.
- The requested default is Stargazer by Alien_I_Trust, https://freesound.org/people/Alien_I_Trust/sounds/785736/. Verify the current source licence; older repository guidance called it CC BY 4.0, while the current verified page lists CC0 1.0. Retain the source, licence, edits, and actual approval locally. See `video-projects.md`.
- Place speech, music, and effects as timed Hyperframes clips. Use its audio contract for gain, fades, and ducking, not a second premixed timeline. Playback or an audio stream alone does not prove good balance.
- Risers, drops, and other musical treatments are creative choices, not automatic additions or blanket prohibitions.

## Honest read

Before presentation, remove unnecessary setup and show the message-bearing payoff early. Spread purposeful motion over the useful scene duration. Check reading time and narration sync. Keep an observable review for each requested concept, not hidden model reasoning. Native checks do not replace creative review or listening.

## Before each checkpoint

1. Check explicit user locks, factual claims, accurate brand assets, licences, and legibility.
2. Check that the chosen treatment serves the concept; do not grade it against a mandatory template.
3. Remove motion and decoration that add no meaning.
4. State any font fallback; do not call a fallback exact brand typography.
