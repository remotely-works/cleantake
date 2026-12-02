#!/usr/bin/env bash
# Install the pinned Nanoframes engine and an isolated Python environment.
#   setup.sh                    install, then print where films go
#   setup.sh --projects <dir>   also save <dir> as the films folder for every later run
# Last lines: NF=<nanoframes cli> FIGCRAFT=<figcraft-cli or empty> PY=<python> DOCS=<engine docs> KITS=<engine kits> PROJECTS=<films folder>
# PROJECTS_SOURCE=<env|saved|default> CLOUD_ORG=<org or empty> CLOUD_URL=<url or empty>. With `default`, the user has not chosen a folder yet.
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
node -e 'if (+process.versions.node.split(".")[0] < 22) { console.error("setup.sh: Nanoframes needs Node 22 or newer"); process.exit(1); }'

if [[ -n "${NANOFRAMES_DIR:-}" && -f "${NANOFRAMES_DIR}/cli.mjs" ]]; then
  ENGINE="$(cd "$NANOFRAMES_DIR" && pwd -P)"
else
  if ! node - "$ROOT" <<'JS'
const fs = require('fs');
const path = require('path');
const root = process.argv[2];
try {
  const wanted = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).dependencies;
  for (const name of Object.keys(wanted)) {
    let folder = root, found = false;
    while (true) {
      const file = path.join(folder, 'node_modules', name, 'package.json');
      if (fs.existsSync(file)) { found = true; break; }
      const parent = path.dirname(folder);
      if (parent === folder) break;
      folder = parent;
    }
    if (!found) process.exit(1);
  }
} catch { process.exit(1); }
JS
  then
    if [[ -f "$ROOT/package-lock.json" ]]; then
      (cd "$ROOT" && npm ci --ignore-scripts --no-audit --no-fund) >&2
    else
      (cd "$ROOT" && npm install --ignore-scripts --no-audit --no-fund) >&2
    fi
  fi
  ENGINE="$(node -e 'console.log(require("path").dirname(require.resolve("nanoframes/package.json",{paths:[process.argv[1]]})))' "$ROOT")"
fi

FIGCRAFT=""
resolve_figcraft() {
  local cached="${NANOFRAMES_FIGCRAFT_HOME:-$HOME/.cache/nanoframes/figcraft}/0.19.0/figcraft-cli"
  if [[ -n "${FIGCRAFT_CLI:-}" && -x "${FIGCRAFT_CLI}" ]]; then
    FIGCRAFT="$FIGCRAFT_CLI"
  elif [[ -x "$cached" ]]; then
    FIGCRAFT="$cached"
  elif command -v figcraft-cli >/dev/null 2>&1; then
    FIGCRAFT="$(command -v figcraft-cli)"
  fi
}
resolve_figcraft
if [[ -z "$FIGCRAFT" && "${CLEANTAKE_SKIP_FIGCRAFT:-0}" != "1" && "$(uname -s)" == "Darwin" && -f "$ENGINE/scripts/setup-figcraft.sh" ]]; then
  bash "$ENGINE/scripts/setup-figcraft.sh" >&2 || echo "setup.sh: warning: figcraft-cli setup failed; infinite-canvas storyboards still work without it" >&2
  resolve_figcraft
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
CLOUD_ORG="$(node -e 'try{const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(process.env.CLEANTAKE_ORG||c.cloud?.org||"")}catch{}' "$CONFIG")"
CLOUD_URL="$(node -e 'try{const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(process.env.CLEANTAKE_API_URL||c.cloud?.api_url||"")}catch{}' "$CONFIG")"
printf 'NF=%s\nFIGCRAFT=%s\nPY=%s\nDOCS=%s\nKITS=%s\nPROJECTS=%s\nPROJECTS_SOURCE=%s\nCLOUD_ORG=%s\nCLOUD_URL=%s\n' \
  "$ENGINE/cli.mjs" "$FIGCRAFT" "$PY" "$ENGINE/docs" "$ENGINE/kits" "$PROJECTS" "$SOURCE" "$CLOUD_ORG" "$CLOUD_URL"
