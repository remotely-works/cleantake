---
description: Make a video with Nanoframes, a brand reference, and optional team narration.
argument-hint: "[brief, brand name or brand folder]"
---

Make the video requested below. Choose the tools, shots and checks. The [Nanoframes checkout](https://github.com/jcllobet/nanoframes/blob/ffc1ddad527d41b3038976ce9078799855987194/AGENTS.md) has the authoring prompt and optional frame renderer. Reuse a local copy at that revision when available. Deliver the playable film and editable sources in the user's films folder, outside the subject repository.

Use the requested brand folder or named pack in `${CLAUDE_PLUGIN_ROOT}/skills/cleantake/assets/brands/`. Otherwise use the team's synced defaults when available. Keep the product's own UI recognizable. Brand files provide artwork, fonts and starting colors. The brief decides how they appear.

For team narration, set `client="${CLAUDE_PLUGIN_ROOT}/skills/cleantake/scripts/video_project.py"`. Use `python3 "$client" cloud status` for the org and cached brand. For first use, sign in with `python3 "$client" cloud login --api-url https://cleantake-cloud.vercel.app`. Use `python3 "$client" narrate lines.txt --cloud --out voice.wav --words words.json`. The service supplies the ElevenLabs account. Reuse an existing take when requested.

$ARGUMENTS
