#!/usr/bin/env bash
# Install the pinned Hyperframes engine and an isolated Python environment.
#   setup.sh                    install, then print where films go
#   setup.sh --projects <dir>   also save <dir> as the films folder for every later run
# Last lines: HF=<hyperframes executable> PY=<python> DOCS=<the engine's own docs> PROJECTS=<the films folder>
# PROJECTS_SOURCE=<env|saved|default>. With `default`, the user has not chosen a folder yet.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
CACHE="${CLEANTAKE_CACHE:-$HOME/.cache/cleantake}"
VENV="$CACHE/venv"
CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/cleantake/config.json"
CHOSEN=""
if [[ $# -eq 2 && "$1" == "--projects" ]]; then CHOSEN="$2"
elif [[ $# -ne 0 ]]; then echo "usage: setup.sh [--projects <dir>]" >&2; exit 2; fi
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
if [[ -n "$CHOSEN" ]]; then
  CHOSEN="${CHOSEN/#\~/$HOME}"
  [[ "$CHOSEN" == /* ]] || { echo "setup.sh: --projects needs an absolute path, such as ~/Cleantake-projects" >&2; exit 2; }
  mkdir -p "$CHOSEN" && [[ -w "$CHOSEN" ]] || { echo "setup.sh: cannot write to $CHOSEN; choose another folder" >&2; exit 1; }
  CHOSEN="$(cd "$CHOSEN" && pwd -P)"
  case "$CHOSEN" in
    /tmp/*|/private/tmp/*|/var/folders/*|/private/var/folders/*)
      echo "setup.sh: warning: macOS empties $CHOSEN on its own; films there lose their sealed batches and decisions" >&2 ;;
    "$HOME/Documents"*|"$HOME/Desktop"*)
      echo "setup.sh: note: macOS asks once before a terminal app reads $HOME/Documents or Desktop, and iCloud's Optimize Mac Storage can offload files there; keep films downloaded" >&2 ;;
  esac
  mkdir -p "$(dirname "$CONFIG")"
  node -e 'const fs=require("fs");const [file,dir]=process.argv.slice(1);let c={};try{c=JSON.parse(fs.readFileSync(file,"utf8"))}catch{};c.projects=dir;fs.writeFileSync(file,JSON.stringify(c,null,2)+"\n")' "$CONFIG" "$CHOSEN"
fi
SAVED="$(node -e 'try{process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).projects||"")}catch{}' "$CONFIG")"
if [[ -n "${CLEANTAKE_PROJECTS:-}" ]]; then PROJECTS="$CLEANTAKE_PROJECTS"; SOURCE=env
elif [[ -n "$SAVED" ]]; then PROJECTS="$SAVED"; SOURCE=saved
else PROJECTS="$HOME/Cleantake-projects"; SOURCE=default; fi
mkdir -p "$PROJECTS"
printf 'HF=%s\nPY=%s\nDOCS=%s\nPROJECTS=%s\nPROJECTS_SOURCE=%s\n' "$ENGINE/bin/hyperframes.mjs" "$PY" "$ENGINE/dist/skills" "$PROJECTS" "$SOURCE"
