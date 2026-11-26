---
description: Ask what video to make, or use /cleantake default-auto to make a draft with saved settings.
---

Make a video about the current project using the `cleantake` skill.

Follow `${CLAUDE_PLUGIN_ROOT}/skills/cleantake/SKILL.md` to start or continue a video.

The user's request, which may be empty:

$ARGUMENTS

Use what the user already told you. Don’t ask again. For example, “use Remotely” means the same as `--brand remotely`.

| In the request | Means |
|---|---|
| `default-auto` as the first argument | use the skill’s default settings and work until the draft is ready for review |
| `--brand <name>`, "use our brand" | brand pack under `assets/brands/`; `--brand-dir` for one outside the package |
| "light", "dark" | starting theme, which can still vary per scene |
| "explainer", "teaser", "walkthrough", "short", "vertical" | type and frame; see `references/video-types.md` |
| "30s", "1min", "2min", "3min", or another stated duration | target film length, including the opening, with the margin in `video-types.md` § Length; skip the length question |
| "variants", "alternatives", `--mode variants` | four materially different candidates, only on explicit request |
| "feeling lucky" | one candidate |
| "no voice", "with elevenlabs", "in Spanish" | narration provider and language |
| "edit the one I picked", "change the opening" | an edit of the selected film: one focused revision |
