#!/usr/bin/env bash
# Install the pinned Hyperframes engine and an isolated Python environment.
# Last lines: HF=<hyperframes executable> PY=<python>.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE="${CLEANTAKE_CACHE:-$HOME/.cache/cleantake}"
VENV="$CACHE/venv"
[[ $# -eq 0 ]] || { echo "setup.sh: takes no options" >&2; exit 2; }
for tool in node npm python3 ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "setup.sh: missing $tool; install it and rerun setup" >&2; exit 1; }
done
node -e 'if (+process.versions.node.split(".")[0] < 22) { console.error("setup.sh: Hyperframes needs Node 22 or newer"); process.exit(1); }'
# npm ci restores the exact dependency tree, not today's registry versions.
if ! node - "$ROOT" <<'JS'
const fs = require('fs'); const root = process.argv[2];
try {
  const wanted = JSON.parse(fs.readFileSync(root + '/package.json')).dependencies;
  for (const [name, version] of Object.entries(wanted)) {
    if (JSON.parse(fs.readFileSync(root + '/node_modules/' + name + '/package.json')).version !== version) process.exit(1);
  }
} catch { process.exit(1); }
JS
then
  npm ci --prefix "$ROOT" --no-audit --no-fund >&2
fi
mkdir -p "$CACHE"
[[ -x "$VENV/bin/python" ]] || python3 -m venv "$VENV"
PY="$VENV/bin/python"
"$PY" -c 'import sys; assert sys.version_info >= (3, 12), "Python 3.12 or newer is required; recreate the cache venv with a newer Python"'
printf 'HF=%s\nPY=%s\n' "$ROOT/node_modules/.bin/hyperframes" "$PY"
