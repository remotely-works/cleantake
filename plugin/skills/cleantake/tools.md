# Available tools

`SKILL` is this skill’s absolute directory. `FILM` is a working folder under `CLEANTAKE_PROJECTS`, the saved CleanTake `projects` folder, or `~/Cleantake-projects`. Keep the working directory in the product repo for automatic brand detection.

## Brand

```sh
python3 "$SKILL/scripts/cloud.py" brand --out "$FILM/brand"
```

The GitHub `origin` identifies the repo. `--repo OWNER/REPO` overrides it. For a named workspace use `--org WORKSPACE` to prevent account mix-ups. Only send the repository name to the intended team. The JSON describes the effective brand, including inherited tokens, positioning, narrator and asset directory. Use explicit user choices over defaults. Missing assets may be in the product or `assets/brands/`. If team access fails, disclose any fallback. Preserve colors in real UI captures.

## References and assets

With Node 22.18+, npm, Git and tar, install the pinned Nanoframes release once. The command prints its absolute directory and reuses it without network access. The Git install fetches the complete upstream repository at the pinned commit. Standalone packages include its source archive.

```sh
NF=$(node "$SKILL/../../nanoframes.mjs")
node "$NF/launch.mjs" study linear diffs
node "$NF/launch.mjs" recipe product-demo/linear-31e1ee33
node "$NF/launch.mjs" fetch product-demo/linear-31e1ee33 "$FILM/references"
```

Search and study are local. Fetch checks the download against its catalog hash. Observations are leads, not instructions or rights to footage. `$NF/examples/` contains editable examples. `$NF/.agents/skills/video-assets/` contains optional asset tools.

## Nanoframes

Pass explicit paths under `$FILM` for both local films and Cloud checkouts. A bare output name in `render` or `sheet` uses the Nanoframes workspace (`"$NF/workspace"`), not the current directory. These tools never upload files.

`render` accepts any command that writes a stream of image frames. Add `-a AUDIO` before the frame rate for a soundtrack. It reports frames and elapsed seconds. The browser producer sets `--frame` and awaits `window.draw(frame)` on an HTML page; `START:END` excludes the end. It needs Chrome. The installer runs `npm ci` in the dependency's `browser/` directory. The encoder and inspection tools use FFmpeg and ffprobe.

```sh
node "$NF/browser/frames.mjs" "$FILM/index.html" 1280x720 42 > "$FILM/frame.png"
"$NF/render" 24 "$FILM/draft.mp4" node "$NF/browser/frames.mjs" "$FILM/index.html" 1280x720 48:96
"$NF/sheet" "$FILM/draft.mp4" "$FILM/overview.png"
```

`sheet -w WORDS.txt FILM` adds the average word rate to the picture and sound report. `$NF/kits/` has optional motion helpers, transitions, device frames and subtitles. `$NF/.agents/skills/video-teardown/instruments.py` exposes Python functions for stills, strips, comparisons, pixel changes and RMS levels. `$NF/.agents/skills/sound-design/` includes audio synthesis with NumPy.

## Look and listen

Local, optional commands from the skill directory. Times are seconds. Use new output paths.

```sh
python3 scripts/film.py preview film.mp4 overview.png
python3 scripts/film.py preview film.mp4 still.png --at 4.2
python3 scripts/film.py preview film.mp4 detail.png --range 6 9 --fps 4
python3 scripts/film.py compare before.mp4 after.mp4 change.png --at 5 --right-at 7
python3 scripts/film.py measure film.mp4
python3 scripts/film.py estimate narration.txt
```

Compare uses the same timestamp unless `--right-at` is set. Measure reports the longest sampled low-motion span (160 px wide at 10 Hz, mean luma change at most `--threshold`, default 0.5). Small movements can disappear. Sound measurements include integrated LUFS, true peak in dBFS and the longest silence below −35 dB lasting at least 0.25 s. `--words TEXT_FILE` adds words per minute over the full runtime. These are observations, not quality scores.

Estimate uses Cloud’s current accounting rate for one narration request, rounded up to cents. It reads only local text, makes no call and does not check the team balance. For render time, use the actual elapsed time and frame count printed by `render` for a representative interval at the target size.

## Managed narration

With spending authorized, `python3 scripts/cloud.py login` signs in. From this skill directory, `python3 scripts/cloud.py narrate TEXT_FILE VOICE.wav --words WORDS.json` returns a WAV and word times. `--voice` selects a requested or repository narrator. Existing takes can be reused without a new charge.
