---
name: cleantake
description: Make or edit a branded video with Nanoframes and optional team narration.
---

Make the requested film. Choose the shots, tools and checks. Deliver the playable file and editable sources in the user's films folder (`CLEANTAKE_PROJECTS`, saved `projects` in the CleanTake config, or `~/Cleantake-projects`).

Follow explicit brand choices in the brief, including a supplied folder or named pack in `assets/brands/`. Otherwise read the team's brand for the repository (`python3 scripts/cloud.py brand --repo OWNER/REPO --out FILM/brand`) and use it when the team has one. It returns the colors, fonts, sign-off, positioning, writing voice, copy rules, call to action and narrator.

Take what neither gives from the product featured in the film. In the subject repo, find its shipped site or app and any design guidance it references. Reuse its actual marks and font files, and look at a representative screen to see how it uses type, color and layout. When the product has no visual identity either, a neutral treatment is fine.

For a visible product change, follow the diff to the affected flow. Capture it from the running app or a matching preview. When showing before and after, use the same state and viewport on the base and head revisions. Keep the captures you use with the film. If a revision is unavailable, show what you can verify.

For managed narration, run `python3 scripts/cloud.py login` once, then `python3 scripts/cloud.py narrate lines.txt voice.wav`. Use `--voice` for a requested or repository-specific voice. Resolve bundled tools and assets from this skill.

Bundled from Nanoframes: `render [-a soundtrack] FPS output.mp4 COMMAND...` accepts a stream of image frames. `node browser/frames.mjs PAGE WIDTHxHEIGHT[@SCALE] FRAME|START:END` films an HTML page frame by frame, setting `--frame` and awaiting `window.draw(frame)`; it needs Chrome and one `npm ci --prefix browser`. `sheet [-w WORDS.txt] FILM` lays a finished film out as one picture and reports its length, loudness and speaking rate. `kits/` has motion written as functions of time, transition classes, and macOS and iOS frames as HTML.

`examples/` holds two PR updates and a product launch the team liked. For a backend change, consider showing a real input and its result instead of inventing a screen. `examples/terminal.html` is an editable example: `kits/terminal.js` reveals recorded output and uses a timed caption to highlight the evidence as it is spoken. Choose it only if it helps explain this change.
