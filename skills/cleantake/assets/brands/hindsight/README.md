# hindsight reference pack

The product's own look: a warm off-white page, one white inset card, hairlines instead of boxes, and violet
where an agent did the work. Select it with `--brand hindsight`.

```bash
$PY "$SKILL/scripts/brand.py" --brand hindsight --theme light --out .cleantake/my-film
```

Every token here is taken from hindsight's `docs/design-system.md`, not sampled from screenshots. If that file
changes, update this pack rather than letting the two drift.

Like every brand pack, this is a **creative reference, not a mandatory full-film skin**. Real product UI,
footage, full-bleed proof shots, and other treatments are all valid in a hindsight film. Only an explicit user
lock makes a creative choice mandatory.

## Palette

| cleantake token | light | dark | source token |
|---|---|---|---|
| ground | `#f7f7f5` | `#1c1c1c` | `--bg-app` |
| card | `#ffffff` | `#232323` | `--bg-surface` |
| deep | `#f7f7f5` | `#2a2a2a` | `--bg-subtle` |
| line | `#e6e6e3` | `#2e2e2e` | `--border-subtle`, composited |
| ink | `#37352f` | `#e6e6e4` | `--text` |
| mute | `#787774` | `#9b9b98` | `--text-secondary` |
| accent | `#2383e2` | `#529cca` | `--accent` |
| accent2 | `#6e56cf` | `#9e8cfc` | `--agent` |

`--border-subtle` is an alpha value in the product, `rgba(55,53,47,.09)` on light and `rgba(255,255,255,.08)`
on dark. Video wants a solid colour, so those are composited over each theme's `--bg-app`.

Contrast is 11.43:1 light and 13.64:1 dark, well clear of the 4.5:1 floor `brand.py` enforces.

**`accent2` is the agent violet, and it means something.** In hindsight, violet marks what an agent wrote and
grey marks what a human wrote. Do not use it as generic decoration in a film about hindsight; it will read as
attribution to anyone who knows the product. Tokens the pack does not carry, because they are status-only in
the product: `--mixed` `#d9730d`/`#e0913b`, `--success` `#0f7b6c`/`#4dab9a`, `--danger` `#e03e3e`/`#ff7369`.

## Type

Inter for display and body, **JetBrains Mono** for code, hashes and paths, matching the product. The full
variable TTF ships in `assets/fonts/` from the upstream JetBrains release, under SIL OFL 1.1 with its licence
alongside. Hashes and durations want tabular numbers; `brand.css` sets that.

The product's scale is 12 for meta, 13 for UI, 14 for body, 16 for section titles, 22 for page titles, with
weights 400, 500 and 600 only. Those are web sizes. Scale up for video and keep the restraint: few sizes, few
weights, hierarchy from weight and colour rather than size jumps.

## Assets

`assets/hindsight-mark-light.svg` and `-dark.svg` are the real marks, copied from the product's
`docs/assets/`. Author them into a scene where they belong. Do not auto-insert the mark before a title; that
reads as a bare boundary.

## House style worth keeping in a film

The design system's principles translate directly to video, and they are the reason the product looks the way
it does:

- **Content first, chrome quiet.** No borders unless two things would otherwise blur. Prefer space and a
  single hairline over boxes.
- **One card only.** The inset surface is the one card. Sections inside it are separated by space and type,
  never by nested cards.
- **No pure black, no pure white text on dark.** The palette already respects this; do not "improve" it.
- **Motion is short and purposeful.** 150ms for hover and colour, 200ms for panels. Nothing bounces and
  nothing loops.
