# Packs

A pack is a set of curated catalog items (`catalog.json`) that share one motion language: the same pace, ease
family, type treatment, and kind of transition. Pick one pack per film, then pick each scene's block from that
pack by what the scene must communicate. Effects from one pack do not clash. Mixing packs is how a film ends up
with a glass device, a hand-drawn arrow, and a glitch caption in the same minute.

See every pack's blocks moving with `$PY "$SKILL/scripts/video_project.py" gallery`, which renders each kept item with
default settings into `~/.cache/cleantake/gallery/<engine>/` (about 10 minutes the first time, instant after) and opens
the page. Search a pack's items with `$PY "$SKILL/scripts/video_project.py" catalog --pack <name>`. Record the pack in each
candidate's `pack`. `seal` warns when an installed catalog block is suppressed or outside that pack.

## Choosing a pack

| Pack | Use for | Feel | Default for |
|---|---|---|---|
| `developer` | PR and change videos, release notes, technical explainers | Precise, calm, code-first | Before-and-after changes |
| `product` | Product explainers and feature walkthroughs | Confident, real UI, camera that leads | Product and repository explainers |
| `launch` | Launch teasers and social shorts | Fast, music-led, playful | Launch teasers |
| `editorial` | Updates for non-technical or executive audiences | Warm, hand-drawn, story-led | Stakeholder and team updates |

In `/cleantake`, offer the two or three packs that fit as the **Visual approach** options, with one line on how
each would feel for this subject. Give the user the gallery link so they can watch each pack before choosing. In `default-auto`, use the default for the video type and record it as an AI
choice. An explicit user request for a specific block wins over the pack.

## Scene intents

What the scene must communicate decides the block. The pack decides which of the listed blocks fit.

| The scene must show | Reach for |
|---|---|
| A code change | `code-diff` (two states), `code-morph` for a refactor or rename |
| One line that matters | `code-highlight` |
| A long file, walked | `code-scroll` |
| New code being written | `code-typing` |
| A command and its real output | `code-terminal-run`, `terminal-simulator` |
| **Code becoming a feature** | `code-highlight` → `zoom-through-transition` or a push through the line → `browser-device-stage` with `agent-cursor` (recipe below) |
| The product in use | `browser-device-stage`, `device-frame-stage`, `agent-cursor`, `cursor-zoom-follow` |
| One region of the UI | `ui-focus-zoom`, `yt-feather-highlight`, `cursor-annotate` |
| Before and after | `before-after-wipe`, `comparison-split` |
| How a system works | `exploded-stack`, `flowchart`, `tracing-beam`, `constellation-hub`, `hw-pipeline` |
| Several features at once | `grid-card-assemble`, `radial-surround`, `screen-flow-carousel`, `pan-stations` |
| A measured result | `count-up`, `number-wheel`, `mk-progress-stat`, `chart-story`, `mk-line-graph` |
| Activity over time | `week-in-merges`, `bar-chart-race` |
| A word that must land | `mk-callout-highlight`, `marker-highlight`, `variable-axis-type` |
| An old claim replaced | `strikethrough-replace`, `kinetic-type-swap` |
| Who is speaking | `lt-clean-bar`, `lt-accent-underline`, `lt-mask-reveal`, `lt-kicker-name` |
| The ending | `cta-lockup`, `cta-close`, `logo-brand-close`, `logo-sting`, `titlecard-lockup` |
| A celebration | `confetti`, `spring-pop` |

## The packs

Each pack lists every block it allows. Use two or three of its transitions in a film, one caption style, and at
most one accent per scene.

### `developer`

- Code: `code-diff`, `code-highlight`, `code-morph`, `code-scroll`, `code-typing`, `code-terminal-run`, `terminal-simulator`, `code-snippet-dark-modern`, `code-snippet-apple-terminal-pro`
- Product: `browser-device-stage`, `agent-cursor`, `ui-focus-zoom`, `zoom-through-transition`
- Explain: `before-after-wipe`, `comparison-split`, `flowchart`, `tracing-beam`, `state-chip-rail`, `exploded-stack`
- Text and numbers: `per-word-rise`, `strikethrough-replace`, `inline-highlight`, `count-up`, `week-in-merges`, `mk-progress-stat`
- Transitions: `cut-the-curve`, `directional-wipe`, `fade-through`
- Captions: `caption-clip-wipe`, `caption-weight-shift`
- Close and finish: `cta-lockup`, `titlecard-lockup`, `dynamic-grid`, `success-check`
- Motion: arrivals `power3.out` at 0.4–0.6 s, no bounce, holds on code long enough to read. Dark code surfaces
  on a light film are fine; keep everything else in the film's theme.

### `product`

- Product: `browser-device-stage`, `device-frame-stage`, `agent-cursor`, `cursor-zoom-follow`, `ui-focus-zoom`, `oversized-cursor`, `typed-prompt`, `streaming-text`, `native-notification-pop`, `screen-flow-carousel`, `cursor-annotate`
- Camera: `push-in`, `pull-back-reveal`, `pan-stations`, `focus-rack`, `macos-tahoe-liquid-glass`, `ui-3d-reveal`
- Code: `code-highlight`, `code-typing` (for code-to-feature beats only)
- Explain and numbers: `before-after-wipe`, `grid-card-assemble`, `radial-surround`, `count-up`, `chart-story`
- Text: `focus-blur-resolve`, `kinetic-type-swap`, `per-word-rise`
- Transitions: `zoom-through-transition`, `match-cut`, `fade-through`
- Captions: `caption-weight-shift`, `caption-clip-wipe`
- Close and finish: `cta-close`, `testimonial-card`, `vignette`
- Motion: the camera leads and settles; one hero move per shot; the cursor causes every change.

### `launch`

- Text: `headline-slam`, `split-flap-board`, `ticker-takeover`, `kinetic-type-swap`, `variable-axis-type`
- Captions: `caption-kinetic-slam`, `caption-highlight`
- Transitions: `whip-pan-cut`, `match-cut`, `text-match-cut`, `type-match-cut`, `parallax-zoom`, `zoom-through-transition`
- Devices and camera: `multi-device-splay`, `macos-tahoe-liquid-glass`, `vfx-iphone-device`, `carousel-vision-1`, `push-in`
- Code and product: `code-particle-assemble`, `code-highlight`, `browser-device-stage`, `agent-cursor`
- Numbers: `count-up`, `number-wheel`
- Accents: `confetti`, `beat-accent`, `spring-pop`, `motion-blur`
- Close and finish: `logo-sting`, `cta-close`, `grain-overlay`
- Motion: cut on the beat, shots of 0.5–2 s, real overshoot on position only, one big payoff held still.

### `editorial`

- Text: `per-word-rise`, `marker-highlight`, `mk-callout-highlight`, `focus-blur-resolve`, `strikethrough-replace`
- Callouts: `vox-annotate`, `hw-callout-circle`, `hw-arrow`, `hw-underline`, `inline-highlight`
- Explain: `hw-pipeline`, `constellation-hub`, `before-after-wipe`, `grid-card-assemble`
- Numbers: `chart-story`, `mk-line-graph`, `mk-progress-stat`, `number-wheel`, `world-map`, `nyc-paris-flight`
- Product: `browser-device-stage`, `ui-focus-zoom`
- Transitions: `fade-through`, `iris-reveal`, `type-match-cut`
- Captions: `caption-editorial-emphasis`
- Lower thirds: `lt-accent-underline`, `lt-kicker-name`
- Close and finish: `titlecard-lockup`, `testimonial-card`, `grain-overlay`, `halftone-field`
- Motion: unhurried; hand-drawn marks draw on with the narration word; never glass, 3D devices, or glitch.

## Code becomes the feature

The strongest beat in a change video: the viewer sees the line, then sees what it does.

1. Install `code-highlight` (or `code-diff`), then fill it with the real lines:
   `node "$SKILL/scripts/code_block.mjs" "$PROJECT/compositions/code-highlight.html" --lang python --code <file holding the excerpt> --line <0-based> --duration <s> --title <real path>`.
   The excerpt is verbatim lines from the repository; mark any omission (`code-vocabulary.md`).
2. Hold the highlighted line long enough to read, then push the camera through it: scale the block's wrapper
   toward the line with an ease-in and let the next shot arrive at the fastest frame (`motion.md`, cuts).
3. Land on the product doing that thing: `browser-device-stage` with a real capture in its screen slot, and
   `agent-cursor` clicking the control the code drives. Narration names the feature on the cut.

## Using catalog components in cleantake

- Install with `"$HF" add <name> --dir "$PROJECT" --no-clipboard`. Blocks land in `compositions/`, components in
  `compositions/components/`; most mount as sub-compositions with `data-composition-src`.
- Some components are paste-in snippets: a bare `<div class="hf-catalog-…">` (or only a style) with no
  `data-composition-id`, plus a "Timeline integration" comment. Mounting one fails with "no element with a
  data-composition-id". Paste the markup, style, and script into the scene and add the commented tweens to the scene
  timeline at the beat. The gallery marks them `snippet`. At v0.9.23: `directional-wipe`, `fade-through`,
  `focus-blur-resolve`, `strikethrough-replace`, `terminal-simulator`, `streaming-text`, `number-wheel`,
  `inline-highlight`, `dynamic-grid`, `confetti`, `success-check`, `vignette`, `grain-overlay`, `filmed-screen`,
  `parallax-zoom`, `motion-blur`. `number-wheel`'s documented tween animates `y` and fails lint
  (`gsap_css_transform_conflict`); tween `transform` instead.
- Components read their own variables (`--bg`, `--fg`, `--surface`, `--border`, `--muted`, `--brand`,
  `--accent-2`, `--font-display`, `--font-body`, `--font-mono`). `brand.css` sets them from the film's look, so
  components follow the brand; override one on a host to restyle a single block.
- A block stops at its own length, whatever its host's `data-duration` says: `code-terminal-run` vanishes at 5 s
  in an 8 s slot. After installing, set its length to the slot:
  `$PY "$SKILL/scripts/video_project.py" fit "$PROJECT/compositions/components/<name>.html" --duration <slot>`.
  Code blocks take `--duration` in `code_block.mjs` instead (`code-vocabulary.md`).
- `add` calls `code-terminal-run` a paste-in, but it is a mountable `<template>` sub-composition: mount it like a block.
- Many blocks ship white type for a dark ground (`cta-lockup`, `headline-slam`, `kinetic-type-swap`, the lower
  thirds). On a light film, give them a dark plate or restyle them.
- Give every component host an explicit box: `position:absolute; left:0; top:0; width:1920px; height:1080px`.
  Components measure their host; an unsized host puts cursors and targets in the wrong place.
- Pass settings through the host's `data-variable-values` JSON. Put slot templates (for example
  `<template data-slot="browser-device-stage-screen">`) inside `<body>` after the root element; a template before
  the root makes `check` mistake it for the root.
- Stock components can fall below cleantake's bars: small labels (`text_below_floor`) and low-contrast accents.
  Set accents with enough contrast, scale small chrome, and treat the check warnings as real.
- Code blocks are 1920×1080 surfaces with small type. Scale the host when the snippet is short, and keep it clear
  of captions.
