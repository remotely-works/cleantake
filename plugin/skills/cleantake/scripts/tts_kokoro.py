#!/usr/bin/env python3
"""tts_kokoro.py — free, local narration for a cleantake film, one WAV per script line. No API key, no cost.

Runs the pinned Hyperframes engine's own `tts` command (Kokoro-82M) for each line of lines.txt:
<out>/raw/t<i>.wav (Kokoro's output, kept) and <out>/t<i>.wav (48 kHz mono, edge silence trimmed), the same layout
as tts_elevenlabs.py, so word timing, captions and `tts_elevenlabs.py rebuild` work unchanged (references/voice.md).

  $PY tts_kokoro.py "$A/lines.txt" --voice af_heart --out "$A"                 # every line
  $PY tts_kokoro.py "$A/lines.txt" --voice af_heart --lines 2,4 --out "$A"     # redo some lines
  $PY tts_kokoro.py "$A/lines.txt" --speakers "$A/speakers.json" --out "$A"    # several speakers

Voices: `$HF tts --list`. The first run downloads the Kokoro model (about 340 MB) into ~/.cache/hyperframes/tts.
Needs the kokoro-onnx package in this Python; if it is missing, the script prints the one install command.
"""
import argparse, importlib.util, json, os, subprocess, sys, tempfile
from pathlib import Path

from tts_elevenlabs import SR, decode, read_lines, trim

ROOT = Path(__file__).resolve().parent.parent


def engine():
    """The pinned Hyperframes CLI, found the way setup.sh finds it."""
    resolve = 'console.log(require("path").dirname(require.resolve("hyperframes/package.json",{paths:[process.argv[1]]})))'
    r = subprocess.run(["node", "-e", resolve, str(ROOT)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"tts_kokoro: no Hyperframes engine for {ROOT}; run: bash {ROOT}/scripts/setup.sh")
    return str(Path(r.stdout.strip()) / "bin" / "hyperframes.mjs")


def voices(a, count):
    if a.voice:
        return [a.voice] * count
    try:
        data = json.loads(Path(a.speakers).read_text(encoding="utf-8"))
        speakers, assignments = data["speakers"], data["lines"]
        if len(assignments) != count:
            raise ValueError(f"{len(assignments)} speaker names for {count} script lines")
        return [speakers[s] for s in assignments]
    except (OSError, ValueError, KeyError, TypeError) as e:
        sys.exit(f"tts_kokoro: invalid speaker map {a.speakers}: {e}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lines")
    who = ap.add_mutually_exclusive_group(required=True)
    who.add_argument("--voice", help="Kokoro voice ID, such as af_heart; list them with `$HF tts --list`")
    who.add_argument("--speakers", help="JSON speaker map: Kokoro voice IDs by name, one name per script line")
    ap.add_argument("--out", required=True)
    ap.add_argument("--lines", dest="pick", help="only these line numbers, e.g. 2,4")
    ap.add_argument("--lang", help="phonemizer language, e.g. es; by default from the voice prefix")
    ap.add_argument("--speed", type=float)
    a = ap.parse_args()

    if not importlib.util.find_spec("kokoro_onnx"):
        sys.exit(f"tts_kokoro: kokoro-onnx is not installed in {sys.executable}. Install it once (free, local):\n"
                 f"  {sys.executable} -m pip install kokoro-onnx soundfile")
    lines = read_lines(a.lines)
    if not lines:
        sys.exit("tts_kokoro: script has no spoken lines")
    try:
        pick = [int(i) for i in a.pick.split(",")] if a.pick else list(range(1, len(lines) + 1))
    except ValueError:
        pick = [0]
    if any(i < 1 or i > len(lines) for i in pick):
        sys.exit(f"tts_kokoro: invalid --lines {a.pick}: use comma-separated numbers between 1 and {len(lines)}")
    cast = voices(a, len(lines))
    hf = engine()
    env = dict(os.environ, HYPERFRAMES_PYTHON=sys.executable, DO_NOT_TRACK="1", HYPERFRAMES_NO_TELEMETRY="1")
    raw = Path(a.out) / "raw"
    raw.mkdir(parents=True, exist_ok=True)

    import soundfile as sf
    total = 0.0
    for i in pick:
        # Pass the line as a file, so text such as "notes.txt" or "--help" is spoken, not read as a path or option.
        with tempfile.TemporaryDirectory() as tmp:
            text = Path(tmp) / "line.txt"
            text.write_text(lines[i - 1], encoding="utf-8")
            cmd = ["node", hf, "tts", "--text-file", str(text), "--voice", cast[i - 1], "--output", str(raw / f"t{i}.wav")]
            cmd += ["--lang", a.lang] if a.lang else []
            cmd += ["--speed", str(a.speed)] if a.speed else []
            r = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if r.returncode:
            sys.exit(f"tts_kokoro: Hyperframes tts failed on line {i} ({cast[i - 1]}):\n{(r.stdout + r.stderr)[-600:]}\n"
                     f"Check the voice ID against `node {hf} tts --list`.")
        x = trim(decode((raw / f"t{i}.wav").read_bytes()))
        sf.write(Path(a.out) / f"t{i}.wav", x, SR)
        (raw / f"t{i}.mp3").unlink(missing_ok=True)  # an ElevenLabs take of this line is now stale
        total += len(x) / SR
        print(f"  t{i}  {cast[i - 1]}  {len(x) / SR:.2f}s  {lines[i - 1][:70]}", file=sys.stderr)
    print("kokoro", "lines", pick, f"total {total:.1f}s →", a.out)


if __name__ == "__main__":
    main()
