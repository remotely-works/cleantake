---
name: cleantake
description: Make or edit a branded video with Nanoframes and optional team narration.
---

Make the requested film. Choose the shots, tools and checks. Deliver the playable file and editable sources in the user's films folder (`CLEANTAKE_PROJECTS`, saved `projects` in the CleanTake config, or `~/Cleantake-projects`).

Use the requested brand folder or a named pack in `assets/brands/`. For team defaults run `python3 scripts/cloud.py brand --repo OWNER/REPO --out FILM/brand`. Brand assets and colors are starting points.

For managed narration, run `python3 scripts/cloud.py login` once, then `python3 scripts/cloud.py narrate lines.txt voice.wav`. Use `--voice` for a requested or repository-specific voice. Resolve bundled tools and assets from this skill. The bundled Nanoframes `render [-a soundtrack] FPS output.mp4 COMMAND...` accepts a stream of image frames.
