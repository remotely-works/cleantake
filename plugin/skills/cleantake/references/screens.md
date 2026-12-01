# Mapping Real Product Repos into Storyboards & Screens

CleanTake films show **real product screens**, not invented wireframes. Use this pipeline to map a subject
repository into a structured storyboard, capture or render authentic high-DPI screens, round-trip them through
FigCraft (`nanoframes storyboard`), and bring crisp assets into Nanoframes scenes.

## 1. Map the repository (`storyboard/screens.json`)

Inspect the subject repository first (routes, views, SwiftUI/AppKit controllers, CSS design tokens, fonts,
marks, CLI commands, and recent commits/PRs for release videos). Pick the **4–7 decisive screens** that prove
the film's core idea—never dump every route in the repo.

Write `$PROJECT/storyboard/screens.json`:

```json
{
  "app": "Product Name",
  "repository": "org/repo",
  "platform": "Web | macOS | iOS | CLI",
  "device": { "kind": "mac", "width": 1280, "height": 720, "cornerRadius": 14 },
  "screens": [
    {
      "id": "01-hero-state",
      "title": "1. Short title",
      "flow": "One sentence describing what happens on this screen.",
      "route": "apps/web/src/routes/+page.svelte",
      "components": ["ComponentA", "ComponentB"]
    }
  ]
}
```

Use `"device": { "kind": "ios", "width": 393, "height": 852, "cornerRadius": 53 }` for mobile apps, and
`"kind": "mac", "width": 1280, "height": 720, "cornerRadius": 14` (or `1920×1080`) for desktop/web apps.

## 2. Acquire screens using the highest-fidelity pathway

Choose the pathway that gives genuine visual fidelity for the subject's platform:

| Subject type | Best pathway | Output |
|---|---|---|
| **Web app / site (runs locally or live)** | Capture real rendered pages at `@2x` with Chromium/Playwright into `storyboard/captures/<id>.png`, or author faithful HTML screens using the repo's exact CSS tokens, fonts, and SVG marks | `storyboard/captures/*.png` (`@2x`) |
| **macOS app (installed / built locally)** | Record live Retina/4K footage via `node "$NF" record --windows` and `node "$NF" record --out assets/<clip>.mp4 --window <ID> --seconds N --fps 60`, mounted via `<img data-footage>` (`$DOCS/macos-kit.md`). Extract real app icons via `node "$KITS/extract-icons.mjs" macos --out assets/icons --app "/path/to/App.app"` | 4K CFR MP4 + PNG captures |
| **macOS app (repo-only / outside-app chrome)** | Compose deterministic screens using `$KITS/macos/` (`macos.css`, `macos.js`, `macos-ui-kit.figcraft`) and real repo strings/controllers | `storyboard/captures/*.png` |
| **iOS app (installed or Xcode build)** | Record via iPhone Mirroring (`phone-harness`) or Xcode Simulator (`xcrun simctl recordVideo`) → `<img data-footage>` (`$DOCS/ios-kit.md`) | Native MP4 + PNG captures |
| **iOS app (repo-only / outside-app chrome)** | Compose Lock Screen, Dynamic Island, Notifications, iMessage, Share Sheet with `$KITS/ios/` + `extract-icons.mjs ios` | `storyboard/captures/*.png` |
| **CLI / library / PR diff** | Capture real command output and syntax-highlight real source with `scripts/code_block.mjs` (Shiki), optionally framed inside `$KITS/macos/` Terminal | HTML scenes / captures |

Always capture raster screen assets at **at least 2× density** (e.g., `2560×1440` or `3840×2160`) so 4K
delivery (`--scale 2`) and camera push-ins stay sharp with zero pixelation.

## 3. Infinite-canvas storyboard + headless `figcraft-cli` (installed by default on macOS)

The canonical storyboard contract is `storyboard/screens.json` + `storyboard/captures/*.png` (or `.svg`).
`setup.sh` installs the standalone, headless **`figcraft-cli 0.19.0`** binary by default on macOS (no FigCraft
desktop app and no login required; printed as `FIGCRAFT`).

- `video_project.py storyboard push "$PROJECT/storyboard"` reads `screens.json` + `captures/*`, always
  generates the zero-dependency interactive infinite-canvas HTML viewer (`storyboard/index.html`) and
  `storyboard/storyboard.json` (which records the viewer path, captures, and FigCraft node IDs), **and**
  automatically generates `storyboard/storyboard.figcraft` whenever `figcraft-cli` is available (pass
  `--no-figcraft` to skip `.figcraft`).
- `video_project.py storyboard pull "$PROJECT/storyboard/storyboard.json" --out "$PROJECT/assets/screens"`
  copies the canonical captures straight into `assets/screens/` (pass `--figcraft --format svg|png --scale 2`
  to export directly from `.figcraft` after editing nodes with `figcraft-cli`). Note:
  - `--scale N` multiplies the **`device` frame dimensions** from `screens.json` (e.g. `1280×720` at
    `--scale 2` exports `2560×1440`), regardless of the input capture resolution.
  - `pull` also writes a `storyboard.json` manifest into `--out` alongside the exported images; filter for
    `*.png` / `*.svg` when iterating screen assets.
- When `clean_video_editor` is running, the same storyboard opens at `/projects/<id>/storyboard`.

```bash
# Build infinite-canvas viewer (storyboard/index.html) + storyboard.figcraft (automatic when figcraft-cli is installed)
$PY "$SKILL/scripts/video_project.py" storyboard push "$PROJECT/storyboard"

# Pull screens into assets/screens/ (or add --figcraft --format png --scale 2 to export from .figcraft)
$PY "$SKILL/scripts/video_project.py" storyboard pull "$PROJECT/storyboard/storyboard.json" \
  --out "$PROJECT/assets/screens"

# Inspect a .figcraft file, search bundled UI kits, render a page, or export a single frame
$PY "$SKILL/scripts/video_project.py" storyboard info "$PROJECT/storyboard/storyboard.figcraft"
$PY "$SKILL/scripts/video_project.py" storyboard kit macos --query dock
$PY "$SKILL/scripts/video_project.py" storyboard render "$PROJECT/storyboard/storyboard.figcraft" -o "$PROJECT/out/storyboard-page.png"
$PY "$SKILL/scripts/video_project.py" storyboard export "$PROJECT/storyboard/storyboard.figcraft" --node <NODE_ID> --format png --scale 2 -o "$PROJECT/assets/screens/custom.png"
```

### Programmatic `.figcraft` editing with `figcraft-cli run`

Every agent (Claude Code, Gemini/Neon, Codex/GPT) can mutate `.figcraft` files headlessly via a JSON array of
commands passed to `storyboard run` (one JSON result object per line on stdout):

```bash
cat > /tmp/edit-board.json <<'JSON'
[
  { "command": "node.create", "params": { "type": "text", "name": "Callout", "x": 56, "y": 10, "text": "v0.34.1 Highlight", "props": { "fontFamily": "Inter", "fontWeight": 700, "fontSize": 18, "fill": "#E4F222" } } }
]
JSON
$PY "$SKILL/scripts/video_project.py" storyboard run /tmp/edit-board.json \
  --in "$PROJECT/storyboard/storyboard.figcraft" \
  --out "$PROJECT/storyboard/storyboard.figcraft" \
  --in-place
```

Pass `--in-place` whenever `--out` matches `--in` (it is `figcraft-cli`'s explicit overwrite guard).
To read back node text or properties from a `.figcraft` file (which is a compressed ZIP archive), run a
read-only `node.get` command instead of `grep`:
`[{"command":"node.get","params":{"id":16,"fields":["name","text"]}}]` with `--in "$PROJECT/storyboard/storyboard.figcraft"`.
Use `--no-system-fonts` if you need identical cross-machine text metrics. Discover all supported headless
commands with `"$FIGCRAFT" commands`. On non-macOS hosts without `figcraft-cli`, `storyboard push` and `pull`
still work cleanly via the built-in infinite-canvas HTML viewer (`--no-figcraft`).

## 4. Guided vs. `default-auto` behavior

- **Guided (`/cleantake`):**
  1. Present the mapped screen list (`storyboard/screens.json`) and open `storyboard/index.html` (or
     `/projects/<id>/storyboard` in `clean_video_editor`).
  2. Let the user pan/zoom and select/exclude screens before pulling and authoring HTML scenes.
  3. After authoring static scenes + named poses, run `video_project.py preview` and present
     `out/preview/a/boards/sheet.png` before writing motion modules.
- **Automatic (`/cleantake default-auto`):**
  1. Map repo → capture/render `@2x` screens → `storyboard push` → `storyboard pull` autonomously without
     blocking prompts or any FigCraft dependency.
  2. Retain `storyboard/screens.json` and `storyboard/index.html` in the project directory so the user can
     inspect or refine screen selection during a revision.
