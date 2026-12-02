# Style: look, words and sound

The default look is calm and document-like: space, clear type, and purposeful motion. It is a starting point,
not a skin. The concept, the subject, and explicit user choices take priority over everything on this page.
Only an explicit user lock makes a creative choice mandatory.

A brand pack (`assets/brands/<name>/`; read its `README.md` when one is selected) replaces the palette and type
below. It does not replace the craft: reading time, contrast, hierarchy, and accurate product UI still apply.
It does not change the subject, casting, review workflow, or engine either. White, black, mixed light and dark
scenes, real product UI, footage, and illustration are all valid under any pack. Keep real logos accurate and
use licensed assets.

Motion is `motion.md` (one move), `choreography.md` (several moves), and `motion-vocabulary.md` (names). The
opening and the progress bar are `opening.md`. The review bar is `taste.md`.

## Default palette

`assets/looks/light.json` and `assets/looks/dark.json` supply these as convenient defaults, not an exclusive
list of permitted colours.

| token | light | dark | suggested use |
|---|---|---|---|
| ground | `#ffffff` | `#141414` | starting canvas |
| deep | `#f6f6f6` | `#1c1c1c` | second surface |
| card | `#ffffff` | `#212121` | panels when useful |
| line | `#e4e4e4` | `#303030` | dividers |
| mute | `#767676` | `#9a9a9a` | secondary text |
| ink | `#1a1a1a` | `#ededed` | main text |
| accent | `#1c6fd6` | `#5fa4ec` | emphasis |
| accent2 | `#c2402c` | `#e0695a` | secondary emphasis |

This is a deliberately plain default that borrows no one's identity. A brand pack replaces it:
`assets/brands/notion/` for a calm document look, `assets/brands/remotely/` for Remotely.

Use colour to explain relationships and direct attention. There is no fixed colour-area quota or one-accent
limit. Keep captured UI faithful; do not recolour the product to match a reference. Check contrast against
the actual scene background, not the token table. `brand.py` fails a look whose ink/ground contrast is under
4.5:1.

## Type

Inter is the default display and body face; Geist Mono suits code and commands. Other licensed faces and
expressive typography are allowed when they serve the concept. Real UI keeps its own type.

At 1080p, `28 · 35 · 44 · 55 · 69 · 86 px` is a useful starting scale. Larger type, different weights, centred
composition, or another treatment can be right. Judge legibility, hierarchy, and reading time, not compliance
with a fixed recipe. State any font fallback; never call a fallback exact brand typography.

## Layout

- An 8 px grid and generous margins help alignment. Adapt them to the shot and the frame.
- Quiet panels can use small radii and hairline borders. Panels are not required; a proof may work better
  full-screen.
- Use real screens or accurate reconstructions when they are the evidence.
- Gradients, dark scenes, 3D, particles, texture, and footage are not prohibited. Choose them deliberately, never
  to fill time, and keep them when they belong to the real product. A PDF's page decoration is not a brand
  requirement.

Simplify when that improves the film, not because every frame must look the same.

## Words

- Prefer short lines and one idea at a time. Nine words per line at 16:9, or seven at 9:16, are reading guides,
  not limits on captured UI or meaningful longer text.
- Use concrete verbs and real numbers. Do not make unsupported claims.
- Run `scripts/check_copy.py` on authored screen copy and narration. Review warnings in context. Preserve
  accurate quoted UI and code rather than rewriting them to match a tone template.
- Conversational present-tense narration is a useful default. Choose another voice direction when the concept
  needs it.
- The end card identifies the subject and carries the film's one call to action, with its real command or URL
  (`cta.md`). A Remotely brand reference is not a reason to make the subject Remotely.

## Sound

- Sound supports the story and leaves speech clear. Quiet contact sounds are one option, not a required palette.
  Use licensed local assets.
- **Always ask before selecting background music**, including in `default-auto`. A user-chosen track or an
  explicit request for the default is approval; otherwise ask.
- The requested default is Stargazer by Alien_I_Trust, https://freesound.org/people/Alien_I_Trust/sounds/785736/.
  Verify the current source licence; older repository guidance called it CC BY 4.0, while the current verified
  page lists CC0 1.0. Retain the source, licence, edits, and actual approval locally. See `video-projects.md`.
- Place speech, music, and SFX as explicit entries in `edit/shot-plan.json`'s `audio` array (`src`, `scene`, `at`, `trim`, `duration`, `gain`). See `references/sound.md`.
  ducking, not a second premixed timeline. Playback or an audio stream alone does not prove good balance.
- Risers, drops, and other musical treatments are creative choices, not automatic additions or blanket
  prohibitions.
