# Code beats

A change video has two kinds of beat: **code** (the lines that changed) and **behaviour** (what the change does
when it runs). A film that is all code reads flat. Alternate the two, and end the change on what it does.

## Pick the block

| The beat shows | Block |
|---|---|
| A diff hunk, before → after | `code-diff`, the default |
| A refactor, rename, or signature change | `code-morph` |
| A failing test that now passes | `code-diff`, then `code-highlight` on the passing line |
| A new function written on screen | `code-typing` |
| The one line that matters | `code-highlight` |
| Where the change sits in a long file | `code-scroll` |
| A climax reveal, not for reading | `code-particle-assemble` |
| A real editor or terminal as context | one `code-snippet-*` block (VS Code themes, Apple Terminal profiles) |
| A command and its real output | `code-terminal-run`, `terminal-simulator` |
| A measured number | not a code block: `count-up`, `mk-progress-stat`, or `data-chart` |
| What the change does at runtime | not a code block: a mechanism beat, below |

Search before choosing: `$PY "$SKILL/scripts/video_project.py" catalog --query "<beat>"`. It hides the blocks
cleantake suppresses (`code-3d-extrude` and `code-shader-dissolve` are among them).

## Install, fill, mount

```bash
"$HF" add code-diff --dir "$PROJECT" --no-clipboard
node "$SKILL/scripts/code_block.mjs" "$PROJECT/compositions/code-diff.html" \
  --lang ts --code before.ts --code after.ts --title src/api.ts --duration 6
```

Each `--code` is a file holding a verbatim excerpt from the repository; mark any omission. `code_block.mjs`
bakes pinned Shiki tokens, matches keys across states so shared tokens glide, and replaces the demo file name
with `--title`. Never hand-edit `__TOKENS`. Mount the block as a sub-composition:

```html
<div data-composition-id="code-diff" data-composition-src="compositions/code-diff.html"
     data-start="0" data-duration="6" data-track-index="1" data-width="1920" data-height="1080"></div>
```

## Gotchas

- `code-diff` needs exactly two states and `code-morph` two or more: pass `--code` once per state. Every other
  block takes one.
- `--line` is 0-based for `code-highlight` and 1-based for `code-scroll`.
- Pass `--duration` equal to the host's `data-duration`: a block stops at its own length (5–6 s), whatever the
  host says. A long snippet in `code-typing` still overruns a short clip; shorten the excerpt.
- `--hold` is how long the code stays readable before the change in `code-diff`, `code-highlight` and
  `code-scroll` (default 1.5 s). The engine's own 0.2–0.35 s makes the "before" of a diff unreadable.
- Blocks start with the code visible (`--enter cut`). `--enter fade` restores the engine's fade up from a blank
  editor, which leaves a blank frame at the seam when the block opens a scene.
- Blocks are full-bleed 1920×1080 editor surfaces with 30 px code, a dark glow background, and no caption band.
  On a light film or a short snippet, scale or restyle the host, and keep it clear of captions.
- Blocks bake the `github-dark` theme; the `code-snippet-*` blocks carry their own fixed themes.

## Mechanism beat

A mechanism beat animates what the code does. It is a diagram you build in the scene with GSAP, or a
`flowchart` (`flowchart-vertical` for 9:16, listed with `catalog --portrait`) or `data-chart` block.

| The change touches | Animate | Use |
|---|---|---|
| Retry, backoff, resilience | the request: fire → fail → wait, growing → retry → succeed | a hand-built diagram |
| Caching | two lanes racing: cold hits the database, warm hits the cache | a hand-built diagram |
| Concurrency | a serial lane reshaping into parallel lanes | a diagram or `flowchart` |
| A race or ordering bug | the broken flow, then the fixed one | a hand-built diagram |
| Performance | two timelines or bars racing, the new one first | `data-chart` |
| A refactor or migration | a tangled graph untangling; same inputs, same outputs | `flowchart` or a diagram |
| A new endpoint, pipeline, or state | data taking the new path, states lighting up in order | `flowchart` |

Draw it in the film's own palette. Give it an entrance (nodes and lanes draw on), a development (the flow
runs), and a settle (the resolved state, one accent on the active element). Never let it enter and freeze.

When the code drives something visible, the strongest beat is the line becoming the feature: `packs.md`
§ Code becomes the feature.
