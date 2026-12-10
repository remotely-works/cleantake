---
name: cleantake
description: Make or edit a branded video with Nanoframes and optional team narration.
---

Make the requested film. Choose the shots, tools and checks. Deliver the playable file and editable sources in the user's films folder (`CLEANTAKE_PROJECTS`, saved `projects` in the CleanTake config, or `~/Cleantake-projects`).

Follow explicit brand choices in the brief, including a supplied folder or named pack in `assets/brands/`. Otherwise, use the identity of the product featured in the film. In the subject repo, find its shipped site or app and any design guidance it references. Reuse its actual marks and font files, and look at a representative screen to see how it uses type, color and layout.

For a visible product change, follow the diff to the affected flow. Capture it from the running app or a matching preview. When showing before and after, use the same state and viewport on the base and head revisions. Keep the captures you use with the film. If a revision is unavailable, show what you can verify.

Use team defaults to fill gaps (`python3 scripts/cloud.py brand --repo OWNER/REPO --out FILM/brand`). When the product has no visual identity or team brand, a neutral treatment is fine.

For managed narration, run `python3 scripts/cloud.py login` once, then `python3 scripts/cloud.py narrate lines.txt voice.wav`. Use `--voice` for a requested or repository-specific voice. Resolve bundled tools and assets from this skill. The bundled Nanoframes `render [-a soundtrack] FPS output.mp4 COMMAND...` accepts a stream of image frames.
