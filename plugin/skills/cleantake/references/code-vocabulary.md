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

## Authoring code & terminal beats in Nanoframes

Author code beats directly as clean HTML scenes (`scenes/*.html`) with pinned Shiki syntax highlighting
(`scripts/code_block.mjs`), or frame live terminal commands inside `$KITS/macos/` Terminal windows
(`terminalWindow` from `$KITS/macos/macos.js`). Animate line focus, before→after `.nf-wipe` diffs, or
camera push-ins in the scene's external `*-motion.js` module using `page/motion.js` (`cameraTransform`,
`spring`, `maskReveal`).

## Mechanism beat

A mechanism beat animates what the code does. Build it as a clean SVG/DOM diagram inside the scene HTML and
drive it deterministically from `{ frame, local, time }` in `scenes/*-motion.js`.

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
