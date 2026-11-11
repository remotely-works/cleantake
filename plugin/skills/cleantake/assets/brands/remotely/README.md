# Remotely brand reference

A reusable starting point for Remotely-related videos, **not a mandatory theme or an official full-frame style specification**. The supplied PDF is a reference. Its page decoration must not be promoted to brand identity. The user confirmed that the earlier pink/lilac page background is not an official Remotely background.

Use verified logo assets and licensed fonts accurately. Layout, background, media, and motion remain creative choices unless the user explicitly locks them. White, black, mixed light/dark scenes, real product UI, footage, and other suitable treatments are allowed. Do not force every scene into a document/card template.

## Use with cleantake

```text
/cleantake --brand remotely light explainer
/cleantake default-auto --brand remotely dark teaser no voice
```

Brand and theme are separate starting preferences. Light/dark selects starter tokens, not a restriction on every scene. See `../../../references/style.md` for creative guidance and `../../../references/taste.md` for the review checks.

```bash
# PY is returned by scripts/setup.sh.
$PY "$SKILL/scripts/brand.py" --brand remotely --theme light \
  --out "$PROJECTS/my-repo/my-film"
```

The helper copies full fonts and brand assets and writes `styles/brand.css` plus `metadata/brand.json`. It does not replace authored HTML or a separate film stylesheet. Put scene-specific treatments in authored composition styles rather than treating generated defaults as locks.

## Neutral starter tokens

- Light starts with white, neutral grey surfaces, and dark text.
- Dark starts with black, neutral dark surfaces, and white text.
- Purple is an available reference accent, not a colour that must fill every frame.
- The historical `--page-gradient` variable remains for compatibility, but its default is a solid `var(--ground)`. There is no automatic pink/lilac wash or multicolour stripe.

`look-light.json` and `look-dark.json` are cleantake authoring defaults, not official brand specifications. The swatches and components in the PDF-derived examples are optional inspiration, not an exclusive palette. Other colours and visual material can serve the concept; check text contrast on the actual background.

## Typography reference

Roobert is available for authored headings, Inter for body/UI text, and Geist Mono for code. These are starting choices, not a ban on other suitable licensed type or the subject's own UI fonts.

Remotely's design system specifies **Roobert Semi Bold 600** for headlines, buttons, and emphasis, and
**Inter Regular 400** for body and UI text. Every display role below uses SemiBold; this is the real
specification, not an approximation of a heavier weight.

| Role | Face and weight | Video starting size at 1080p |
|---|---|---|
| Display | Roobert SemiBold 600 | 86 px |
| Heading | Roobert SemiBold 600 | 69 px |
| Section | Roobert SemiBold 600 | 44 px |
| Card title | Roobert SemiBold 600 | 28 px |
| Body | Inter Regular 400 | 28 px |
| Caption | Inter Regular 400 | 22 px |

The video sizes are suggestions. Adapt hierarchy, alignment, scale, and reading time to the shot. Size and
spacing carry the hierarchy here, since the display weight does not change between levels.

### Fonts and licences

- `assets/fonts/Inter.ttf`: full variable font; retain `Inter-OFL.txt`.
- `assets/fonts/Roobert-Regular.otf` and `Roobert-SemiBold.otf`: full fonts from Remotely's official site,
  which publishes these two weights and no others. The team confirmed the licences and authorized internal
  video use; retain `Roobert-NOTICE.md`.
- Heavier weights seen in older PDF-derived layouts are not part of the design system. Do not extract PDF
  subsets or synthesize missing weights; CSS disables synthetic weights for this reason.
- To use another licensed weight deliberately, supply the full OTF through `--font-dir`.

## Layout reference

Generous spacing, left-aligned explanations, clear type, and simple callouts are useful options. The PDF's document spacing and components are not required video layouts. A full-screen demo, strong title, illustration, conversation view, or different framing can be a better choice.

Use numbers for a real sequence. Use panels only when they organise information. Preserve actual product UI rather than recolouring it to pretend it is Remotely UI. A centred end card is an option, not the only place where centring is allowed.

## Assets and provenance

| Asset | Source / purpose |
|---|---|
| `Remotely_Brand_Guidelines.pdf` | Supplied reference; retain unchanged |
| `assets/logo.svg` | Official site lockup |
| `assets/logo-on-dark.svg` | White-wordmark derivative; badge/path geometry retained |
| `assets/icon.svg` | Badge cropped from the official SVG |
| `assets/background.svg` | Historical PDF-derived pink/lilac example; not an official background or a default |
| `assets/accent-stripe.svg` | Historical optional gradient example; not a required brand element |
| `assets/fonts/Roobert-*.otf` | Official site's full Regular/SemiBold; licensed internal use |
| `assets/fonts/Inter.ttf` | Full font from the earlier onetake dependency; SIL OFL |

Use actual logo images without altering their proportions. Place a logo when it serves the concept; it need not appear in every scene. Preserve clear space and contrast. Wait for image/font decoding through the Hyperframes runtime before capture.

Sources checked on 2026-10-13:

- Site: https://www.remotely.works/
- Official SVG: https://cdn.prod.website-files.com/630e1438bf383ecc96b14db0/67d021ec8c1cab37cc786da9_5c36fb84def9cb5392d8c5b7af57a1fb_remotely-logo.svg
- Roobert Regular: https://cdn.prod.website-files.com/630e1438bf383ecc96b14db0/630f04bd43db293e8e3ea2f8_Roobert-Regular.otf
- Roobert SemiBold: https://cdn.prod.website-files.com/630e1438bf383ecc96b14db0/630f04bd4edc6b21dd2fecc5_Roobert-SemiBold.otf

The PDF, logos, and commercial fonts keep their own rights. Cleantake's MIT licence does not relicense them. Roobert is supplied for licensed internal use, not public redistribution. Historical onetake material keeps its separate licence; the active engine is Hyperframes.

## Fork this reference

Copy the folder and replace its guide, looks, CSS, assets, and licensed fonts as needed:

```bash
$PY "$SKILL/scripts/brand.py" --brand-dir /path/to/my-brand --theme light \
  --out "$PROJECTS/my-repo/my-film"
```

Keep the existing look token/type structure for helper compatibility. A new scene treatment does not require a new brand folder or a forced film-wide skin.

## Review

1. Are explicit user locks respected and actual logo assets accurate?
2. Does the visual treatment fit the subject and story rather than copy the PDF page?
3. Is text readable on each actual background?
4. Does the motion communicate something?
5. Is any font fallback stated accurately?
