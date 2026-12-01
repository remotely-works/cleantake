# hindsight reference pack

The product's own look, not a palette with a logo on it. Select it with `--brand hindsight`.

```bash
$PY "$SKILL/scripts/brand.py" --brand hindsight --theme light --out "$PROJECTS/my-repo/my-film"
```

Open **`house-style.html`** after that to see every component against the real sky, in both themes. Build
frames out of these pieces. A film that uses the dusk sky and the activity row is recognisably hindsight
before the logo appears, which is the point.

Every value here is lifted from the product, not sampled from a screenshot:

| From | What it gave |
|---|---|
| `apps/web/src/app.css` | the tokens |
| `HomeCover.svelte` | the dusk sky: four washes, the dot lattice, the grain |
| `SkyFrame.svelte` | the sign-in glow |
| `ContributionGraph.svelte` | the two heat scales |
| `docs/design-system.md` | the principles, radii, type scale |

The tokens come from `app.css` because the design-system doc lags it in three places: the light app background
is `#fbfbfa` not `#f7f7f5`, `--bg-subtle` is `#f9f9f8`, and `--text-secondary` is `#73726e`.

## The signatures

Use **one** per film, not all of them. A frame that is a sky and a heatmap and a metric row is a kitchen sink.

**The dusk sky** (`.hs-cover`) is the band at the top of home: four soft washes placed around the frame, a dot
lattice that catches the light only where the sky is brightest, and grain so the gradients do not band. It has
no edge; the art melts into the surface, so the frame starts in colour. This is the strongest single thing the
product owns. Light is a pale morning over white; dark is the same sky after sunset, kept cool with a touch of
magenta, because orange at low alpha over grey turns brown.

**The sign-in sky** (`.hs-skyframe`) is the glow rising from below the bottom edge that hindsight shows people
arriving from outside. That makes it the right frame for a title card and an end card.

**The activity row** (`.hs-row`) is hindsight's unit of content and the most recognisable thing in it: who, the
verb, what they said in their own words, then a quiet second line with the repository and the harness, and the
time on the right. The time reads first and the hash is de-emphasised.

**The contribution graph** (`.hs-heat`) puts two scales on one grid: warm greys for what a person wrote,
violets for what an agent wrote. A week reading mostly violet is the product's whole argument in one glance.

**The command chip** (`.hs-chip`) is `$ hindsight init` as the product shows it, and is usually the one piece
of copy a viewer might retype.

## Violet means something

`accent2` is the agent violet. In hindsight, **violet marks what an agent wrote and warm grey marks what a
human wrote**. Amber (`--mixed`) is both. Spending violet on decoration, or on a label like the harness name,
empties it of meaning for anyone who knows the product. `accent` (blue) stays links and focus.

## Palette

| cleantake token | light | dark | source |
|---|---|---|---|
| ground | `#fbfbfa` | `#1c1c1c` | `--bg-app` |
| card | `#ffffff` | `#232323` | `--bg-surface` |
| deep | `#f9f9f8` | `#2a2a2a` | `--bg-subtle` |
| line | `#e6e6e3` | `#2e2e2e` | `--border-subtle`, composited |
| ink | `#37352f` | `#e6e6e4` | `--text` |
| mute | `#73726e` | `#9b9b98` | `--text-secondary` |
| accent | `#2383e2` | `#529cca` | `--accent` |
| accent2 | `#6e56cf` | `#9e8cfc` | `--agent` |

`--border-subtle` is an alpha value in the product, so it is composited over each theme's app background to
give video a solid colour. Contrast is 11.84:1 light and 13.64:1 dark, clear of the 4.5:1 floor `brand.py`
enforces.

## Type

Inter for display and body, **JetBrains Mono** for code, hashes, paths and times. The full variable TTF ships
in `assets/fonts/` from the upstream JetBrains release under SIL OFL 1.1, with its licence alongside.

The product uses five sizes and three weights, nothing else: 12, 13, 14, 16, 22 at 400, 500 and 600.
`brand.css` doubles those for 1080p as `--t-meta` through `--t-title`, plus `--t-display` for a title or a big
number. Hierarchy comes from weight and colour, not size jumps. Numbers are tabular.

## Motion

`brand.css` contains no `@keyframes` and no transitions, because Nanoframes needs seekable timelines and a
CSS clock makes preview and render disagree. Author motion in external seekable motion modules (`scenes/*-motion.js`
using `connectPoses` or `page/motion.js`), and match the product's feel: 150ms
ease-out for hover and colour, 200ms for panels, menus at 120ms. The home cover blooms once over 1100ms on
`cubic-bezier(0.22, 1, 0.36, 1)` with the words settling 6px. **Nothing bounces and nothing loops.**

## Assets

`assets/hindsight-mark-light.svg` and `-dark.svg` are the real marks from the product's `docs/assets/`.
`assets/grain.svg` is the app's grain filter, verbatim.

There is no wordmark file: the lockup is the mark beside the product name set in Inter SemiBold, **always
lowercase**. `.hs-lockup` does this. Author the mark into a scene where it belongs rather than stamping it on
the first frame, which reads as a bare boundary.

## House rules worth keeping in a film

From the product's own principles, and they are why it looks the way it does:

- **Content first, chrome quiet.** No borders unless two things would otherwise blur. Space and a single
  hairline beat a box.
- **One card only.** The inset surface is the card. Sections inside it separate by space and type, never by
  nested cards.
- **No pure black and no pure white text on dark.** The palette already respects this; do not "improve" it.
- **Density like a document.** Compact rows, generous page margins.
