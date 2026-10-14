---
description: Make a creative video about this project. Four alternatives to choose from, or one focused take.
---

Make a video about the current project using the `cleantake` skill.

Read `${CLAUDE_PLUGIN_ROOT}/skills/cleantake/SKILL.md` and follow it. Start at the state table: an existing
project under `.cleantake/` is resumed or edited, never restarted.

The user's request, which may be empty:

$ARGUMENTS

Treat anything stated there as already decided and do not ask about it again. Flags map as follows, and plain
language carries the same weight as a flag:

| In the request | Means |
|---|---|
| `--brand <name>`, "use our brand" | brand pack under `assets/brands/`; `--brand-dir` for one outside the package |
| "light", "dark" | starting theme, which can still vary per scene |
| "explainer", "teaser", "walkthrough", "short", "vertical" | type and frame; see `references/video-types.md` |
| "autopilot" | decide unlocked choices yourself; still stop for music and final approval |
| "feeling lucky" | one candidate instead of four |
| "no voice", "with elevenlabs", "in Spanish" | narration provider and language |
| "edit the one I picked", "change the opening" | an edit of the selected film: one focused revision |

Ask every remaining question in a single round, then get to work.
