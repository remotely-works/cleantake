# The cleantake style

Calm, document-like, confident. The film should feel like a well-kept Notion page that started moving: white
space does the work, type carries the meaning, and nothing tries to impress. Every rule below is checkable;
when a frame breaks one, the frame is wrong, not the rule.

The style is fixed. What changes from film to film is the **concept** (the one idea the picture is made of,
onetake §2) — never the look.

## Colour

Use the tokens in `looks/notion-light.json` / `looks/notion-dark.json` (or the product-colours look made from
them). Never a hex value that isn't a token.

| token | light | dark | use |
|---|---|---|---|
| ground | `#ffffff` | `#191919` | the page — at least 60 % of every frame |
| deep | `#f7f7f5` | `#202020` | a quiet second surface: a sidebar, a well, the far plane |
| card | `#ffffff` | `#252525` | blocks that sit on the page |
| line | `#e9e9e7` | `#2f2f2f` | 1 px hairlines, block edges, dividers |
| mute | `#787774` | `#9b9a97` | labels, secondary text, the cursor's trail |
| ink | `#37352f` | `#e6e6e4` | type and the subject |
| accent | `#2383e2` | `#529cca` | **one** thing per beat that means something: the result, the cursor's target, a check |
| accent2 | `#d44c47` | `#df5452` | only for "before" / wrong / removed — at most once in the film |

- Accent covers **≤ 5 %** of any frame. If two things are blue, one of them is wrong.
- Product-colours mode: run `look.py from-shot` on the product's screenshots with `--faces looks/notion-light.json`
  (or dark), then keep ground/ink/line from the Notion look and take only `accent` (and `accent2` if it exists) from
  the product. The page stays Notion; the product lends its one colour.

## Type

- **Inter** for display and text, **Geist Mono** for code, paths, commands, numbers in a table. Nothing else —
  no serif, no condensed, no script, no display faces.
- Display: weight 600, tracking −0.03 em, sentence case. Text: weight 450, tracking −0.011 em.
- A frame has **one** size of headline. Sizes come from a 1.25 scale off the text size; at 1080p: 28 · 35 · 44 ·
  55 · 69 · 86 px. Display never above 96 px — big type is loud.
- Left-aligned by default (it's a document). Centre only the end card and single-word hits.
- No ALL CAPS except real acronyms. No letter-spacing tricks. No outlined, gradient or 3D text.

## Layout

- 8 px grid. Page margin ≥ 120 px at 1080p (≥ 96 px vertical in 9:16).
- Small elements, big ground: the subject rarely fills more than 40 % of the frame, except during a deliberate
  push-in.
- Blocks look like Notion blocks: 6 px radius (cards 10 px), 1 px `line` border, shadow at most
  `0 1px 2px rgba(15,15,15,.06), 0 4px 12px rgba(15,15,15,.04)` on light, none on dark (use `card` vs `ground`).
- Notion-native props are welcome when they mean something: a checkbox, a toggle ▸, a `/` command menu, a callout
  with a single neutral icon, a database row, an inline `code` chip, a page title with a small emoji-free icon.
- Real UI as the material: rebuild the product's actual screens (onetake §4) instead of drawing abstract shapes.

## Motion

- Every move from onetake's library, never hand-tuned easing. Prefer the calm members: `wordRise`, `maskRise`,
  `typeOn`, `tick`, `popIn`, `morphRect`, `zoomThrough`, `gather` → `seal`, a slow `camera` that leads and settles.
- **Soft springs.** Overshoot ≤ 4 %; nothing wobbles twice. onetake's defaults (zeta .47–.62) overshoot 9–18 %,
  so pass `CALM` (`{zeta: .76, omega: 15}`, in the starter) or any zeta ≥ .72 to every spring move. Durations
  0.35–0.7 s for UI moves.
- Use sparingly or not at all: `shake`, `whip`, `impactSplit`, `staccato`, `squash`, `letterDrop`. A launch teaser
  may use **one** hit burst; an explainer uses none.
- One cursor, the macOS arrow in `ink`, moving on onetake's hand paths. It causes things; it never wanders.
- Holds are part of the style: at least one stretch of ≥ 1.2 s where nothing moves but the cursor.
- No light leaks, glows, particles, lens flares, chromatic aberration, film grain, glitch, neon, confetti,
  bokeh, rotating 3D devices, floating phones, gradient meshes.

## Words

- Short lines: ≤ 9 words on screen (≤ 7 in 9:16). One idea per line.
- Concrete verbs and real numbers from the product ("renders 4K in 2 min", not "blazing fast").
- No hype, no exclamation marks, no emoji, no rhetorical openers ("Tired of…?"). `scripts/check_copy.py` enforces
  it; it must PASS before the storyboard checkpoint.
- Narration sounds like a person explaining to a colleague: second person, present tense, plain words, contractions.
- End card: product name, one plain line of what it does, and where to get it (URL or install command in Geist
  Mono). No "Try it now!".

## Sound

- onetake's palette, quiet: soft wood and air for UI contact, sub only under the one big moment. Fewer events than
  beats.
- Music, when there is any: royalty-free, minimal (felt piano, soft pads, light pulse), ducked under narration.
  No risers, no braams, no drops, no stock "corporate uplifting".

## The cringe test (ask before every checkpoint)

1. Would this frame look at home as a still in Notion's, Linear's or Vercel's changelog? If not, simplify.
2. Is anything moving only to look busy? Remove it.
3. Does any line oversell? Replace the adjective with the fact behind it.
4. Is there more than one accent-coloured thing on screen? Pick one.
