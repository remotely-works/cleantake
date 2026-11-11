# Notion reference pack

A calm, document-like starting point: white page, warm near-black type, hairline rules, one blue. Select it
with `--brand notion`.

```bash
$PY "$SKILL/scripts/brand.py" --brand notion --theme light --out "$PROJECTS/my-repo/my-film"
```

Like every brand pack, this is a **creative reference, not a mandatory full-film skin**. White, black, mixed
treatments, the subject's own product UI, and footage are all valid in a Notion-themed film. Only an explicit
user lock makes a creative choice mandatory.

## Palette

| token | light | dark | use |
|---|---|---|---|
| ground | `#ffffff` | `#191919` | page |
| deep | `#f7f7f5` | `#202020` | second surface, callouts, code |
| card | `#ffffff` | `#252525` | panels |
| line | `#e9e9e7` | `#2f2f2f` | hairline rules |
| mute | `#787774` | `#9b9a97` | secondary text |
| ink | `#37352f` | `#e6e6e4` | body text |
| accent | `#2383e2` | `#529cca` | emphasis, checked states |
| accent2 | `#d44c47` | `#df5452` | warnings |

Light passes contrast at 12.26:1 and dark at 14.07:1, well clear of the 4.5:1 floor `brand.py` enforces.

## Type

Inter for display and body, Geist Mono for code. Both ship with the package under `assets/fonts/` and are
SIL OFL 1.1. Display is SemiBold 600 with tight tracking; body is 450.

## What this pack does not include

**No Notion logo, wordmark, icon, or proprietary typeface.** Those are Notion's marks and are not ours to
redistribute. This pack is a palette, a type pairing, and a set of document-furniture styles, observable from
any public Notion page and used here as internal creative reference.

Do not present a film made with this pack as produced by or affiliated with Notion. If the subject of a film
*is* Notion, get the real assets from their brand page rather than reconstructing them here.

## Page furniture

`brand.css` styles the blocks a document-like film tends to need: callouts, checkbox to-do rows with a done
state, database-ish rows, tags, inline code, and a divider. They are optional props. Use one only when it
explains something; a proof often reads better full-screen with nothing around it.

## Making your own

Copy this directory, rename it under `assets/brands/`, and replace `look-light.json`, `look-dark.json`,
`brand.css`, this README, and anything in `assets/`. `brand.py` picks it up by directory name. A pack needs
only the two look files; everything else is optional.
