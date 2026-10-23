---
description: Make one focused video about this project. Create variations only when explicitly requested.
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
| "30s", "1min", "2min", "3min", or another stated duration | total film length, including the opening; skip the length question |
| "autopilot" | decide unlocked choices yourself; still stop for music and final approval |
| "variants", "alternatives", `--mode variants` | four materially different candidates, only on explicit request |
| "feeling lucky" | one candidate, the same as the default |
| "no voice", "with elevenlabs", "in Spanish" | narration provider and language |
| "edit the one I picked", "change the opening" | an edit of the selected film: one focused revision |

Make one video by default. Do not make hidden alternatives and pick one yourself.
Ask every remaining question in a single round, including a separate length question when duration is missing:
30s, 1min, 2min, or 3min, plus the tool's free-text response. Combine related style choices if needed to fit
the tool's question limit. Then get to work.
