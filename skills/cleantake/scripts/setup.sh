#!/usr/bin/env bash
# cleantake setup — finds or fetches the onetake engine, builds a private venv, checks the tools.
#
#   scripts/setup.sh              # engine + venv + checks (safe to run every time; fast when already done)
#   scripts/setup.sh --kokoro     # also the local Kokoro voice (≈ 350 MB of model files)
#   scripts/setup.sh --latest     # move the engine to onetake's newest commit instead of the tested pin
#
# Last lines of output are machine-readable:  ONETAKE=<dir>  PY=<python>  KPY=<kokoro python or ->
set -euo pipefail

PIN="2f5fbd363a0aec22055fbf62489380065737c91d"      # onetake commit cleantake was tested against
REPO="https://github.com/feitangyuan/onetake.git"
CACHE="${CLEANTAKE_CACHE:-$HOME/.cache/cleantake}"
VENV="$CACHE/venv"
KOKORO="$HOME/.cache/kokoro"                         # onetake's vo_tools.py looks here
KOKORO_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"

want_kokoro=0; latest=0
for arg in "$@"; do
  case "$arg" in
    --kokoro) want_kokoro=1 ;;
    --latest) latest=1 ;;
    *) echo "setup.sh: unknown option $arg" >&2; exit 2 ;;
  esac
done

say() { printf '  %s\n' "$*" >&2; }
mkdir -p "$CACHE"

# ── engine ────────────────────────────────────────────────────────────────────────────────────────────────────────
# A copy the user already has wins (ONETAKE_DIR, then an installed skill); otherwise a private clone in the cache,
# kept out of ~/.claude/skills so onetake doesn't trigger on its own next to cleantake.
if [[ -n "${ONETAKE_DIR:-}" ]]; then
  ONETAKE="$ONETAKE_DIR"
elif [[ -f "$HOME/.claude/skills/onetake/SKILL.md" ]]; then
  ONETAKE="$HOME/.claude/skills/onetake"
else
  ONETAKE="$CACHE/onetake"
  if [[ ! -d "$ONETAKE/.git" ]]; then
    say "fetching onetake → $ONETAKE"
    git clone -q "$REPO" "$ONETAKE"
  fi
  if (( latest )); then
    git -C "$ONETAKE" fetch -q origin && git -C "$ONETAKE" checkout -q origin/HEAD
  elif [[ "$(git -C "$ONETAKE" rev-parse HEAD)" != "$PIN" ]]; then
    git -C "$ONETAKE" fetch -q origin "$PIN" 2>/dev/null || true
    git -C "$ONETAKE" checkout -q "$PIN"
  fi
fi
[[ -f "$ONETAKE/scripts/render.py" ]] || { echo "setup.sh: no onetake engine at $ONETAKE" >&2; exit 1; }
say "engine   $ONETAKE @ $(git -C "$ONETAKE" rev-parse --short HEAD 2>/dev/null || echo '?')"

# ── venv ──────────────────────────────────────────────────────────────────────────────────────────────────────────
PKGS=(playwright numpy scipy Pillow matplotlib fonttools brotli opencv-python faster-whisper soundfile)
if [[ ! -x "$VENV/bin/python" ]]; then
  say "building venv → $VENV"
  python3 -m venv "$VENV"
fi
PY="$VENV/bin/python"
# cv2 and faster_whisper (PyAV) each bundle libavdevice; onetake never loads both in one process, so check apart
if ! { "$PY" -c "import playwright, numpy, scipy, PIL, matplotlib, fontTools, brotli, cv2" && "$PY" -c "import faster_whisper, soundfile"; } 2>/dev/null; then
  say "installing python packages (one time)"
  "$PY" -m pip install -q --upgrade pip
  "$PY" -m pip install -q "${PKGS[@]}"
fi
if ! ls "$HOME/Library/Caches/ms-playwright"/chromium-* >/dev/null 2>&1 && ! ls "$HOME/.cache/ms-playwright"/chromium-* >/dev/null 2>&1; then
  say "installing chromium for playwright (one time)"
  "$PY" -m playwright install chromium >/dev/null
fi
say "python   $PY"

# ── kokoro (optional) ─────────────────────────────────────────────────────────────────────────────────────────────
KPY="-"
if (( want_kokoro )) || [[ -x "$KOKORO/venv/bin/python" ]]; then
  mkdir -p "$KOKORO"
  [[ -x "$KOKORO/venv/bin/python" ]] || { say "building kokoro venv"; python3 -m venv "$KOKORO/venv"; }
  KPY="$KOKORO/venv/bin/python"
  "$KPY" -c "import kokoro_onnx, soundfile, scipy" 2>/dev/null || "$KPY" -m pip install -q kokoro-onnx soundfile scipy
  for f in kokoro-v1.0.onnx voices-v1.0.bin; do
    [[ -s "$KOKORO/$f" ]] || { say "downloading $f"; curl -fsSL -o "$KOKORO/$f" "$KOKORO_URL/$f"; }
  done
  say "kokoro   $KPY"
fi

# ── tools ─────────────────────────────────────────────────────────────────────────────────────────────────────────
missing=()
for t in ffmpeg ffprobe node git; do command -v "$t" >/dev/null || missing+=("$t"); done
if (( ${#missing[@]} )); then
  echo "setup.sh: missing ${missing[*]} — on macOS: brew install ${missing[*]/ffprobe/}" >&2
  exit 1
fi
[[ -n "${ELEVENLABS_API_KEY:-}" ]] && say "elevenlabs key found" || say "elevenlabs key not set (only needed for that voice)"

echo "ONETAKE=$ONETAKE"
echo "PY=$PY"
echo "KPY=$KPY"
