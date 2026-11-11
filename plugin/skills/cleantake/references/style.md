# Visual style

The default look is calm and document-like: space, clear type, and purposeful motion. It is a starting point,
not a skin. The concept, the subject, and explicit user choices take priority over everything on this page.

A brand pack (`assets/brands/<name>/`) replaces the palette and type below. It does not replace the craft:
reading time, contrast, hierarchy, and accurate product UI still apply. Motion, words, and sound are in
`production.md`.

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
limit. White, black, mixed treatments, product colours, screenshots, footage, and illustration are all
available. Keep captured UI faithful; do not recolour the product to match a reference. Check contrast against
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
- Gradients, dark scenes, footage, and other backgrounds are not prohibited. Choose them deliberately rather
  than inheriting decoration from a reference document. A PDF's page decoration is not a brand requirement.

## Review each frame

1. Does the frame make its message clear and respect explicit user locks?
2. Does the treatment fit the subject and concept?
3. Is motion purposeful and text readable in the time it is on screen?
4. Are the product claims and the depicted UI accurate?

Simplify when that improves the film, not because every frame must look the same.
