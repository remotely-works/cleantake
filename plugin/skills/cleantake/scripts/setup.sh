#!/usr/bin/env bash
# Install the pinned Hyperframes engine and an isolated Python environment.
# Last lines: HF=<hyperframes executable> PY=<python> DOCS=<the engine's own docs> PROJECTS=<the films folder>.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE="${CLEANTAKE_CACHE:-$HOME/.cache/cleantake}"
VENV="$CACHE/venv"
[[ $# -eq 0 ]] || { echo "setup.sh: takes no options" >&2; exit 2; }
for tool in node npm ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "setup.sh: missing $tool; install it and rerun setup" >&2; exit 1; }
done
node -e 'if (+process.versions.node.split(".")[0] < 22) { console.error("setup.sh: Hyperframes needs Node 22 or newer"); process.exit(1); }'
# npm ci restores the exact dependency tree, not today's registry versions.
if ! node - "$ROOT" <<'JS'
const fs = require('fs'); const root = process.argv[2];
try {
  const wanted = JSON.parse(fs.readFileSync(root + '/package.json')).dependencies;
  const path = require('path');
  for (const [name, version] of Object.entries(wanted)) {
    let folder = root, found = false;
    while (true) {
      const file = path.join(folder, 'node_modules', name, 'package.json');
      if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file)).version === version) { found = true; break; }
      const parent = path.dirname(folder);
      if (parent === folder) break;
      folder = parent;
    }
    if (!found) process.exit(1);
  }
} catch { process.exit(1); }
JS
then
  (cd "$ROOT" && npm ci --ignore-scripts --no-audit --no-fund) >&2
fi
recent() { "$1" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; }
PYTHON=""
for candidate in python3.14 python3.13 python3.12 python3; do
  if command -v "$candidate" >/dev/null && recent "$candidate"; then PYTHON="$(command -v "$candidate")"; break; fi
done
[[ -n "$PYTHON" ]] || { echo "setup.sh: needs Python 3.12 or newer (macOS: brew install python)" >&2; exit 1; }
mkdir -p "$CACHE"
PY="$VENV/bin/python"
[[ -x "$PY" ]] && ! recent "$PY" && rm -rf "$VENV"
[[ -x "$PY" ]] || "$PYTHON" -m venv "$VENV"
"$PY" -c 'import numpy, soundfile' 2>/dev/null ||
  "$PY" -m pip install -q --disable-pip-version-check numpy==2.5.4 soundfile==0.14.0 >&2
ENGINE="$(node -e 'console.log(require("path").dirname(require.resolve("hyperframes/package.json",{paths:[process.argv[1]]})))' "$ROOT")"
PROJECTS="${CLEANTAKE_PROJECTS:-$HOME/Cleantake-projects}"
mkdir -p "$PROJECTS"
printf 'HF=%s\nPY=%s\nDOCS=%s\nPROJECTS=%s\n' "$ENGINE/bin/hyperframes.mjs" "$PY" "$ENGINE/dist/skills" "$PROJECTS"
