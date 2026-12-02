#!/usr/bin/env python3
"""tts_kokoro.py — free, local narration for a cleantake film, one WAV per script line. No API key, no cost.

Runs the pinned Nanoframes engine's `narrate --engine kokoro` command for each line of lines.txt:
<out>/raw/t<i>.wav (Kokoro's output, kept), <out>/t<i>.wav (48 kHz mono, edge silence trimmed), and
<out>/t<i>.words.json (word timestamps when generated), the same layout as tts_elevenlabs.py.

  $PY tts_kokoro.py "$A/lines.txt" --voice af_heart --out "$A"                 # every line
  $PY tts_kokoro.py "$A/lines.txt" --voice af_heart --lines 2,4 --out "$A"     # redo some lines
  $PY tts_kokoro.py "$A/lines.txt" --speakers "$A/speakers.json" --out "$A"    # several speakers
"""
import argparse, json, os, subprocess, sys, tempfile
from pathlib import Path

from tts_elevenlabs import SR, decode, read_lines, trim

ROOT = Path(__file__).resolve().parent.parent


def engine():
    """The pinned Nanoframes CLI, matching setup.sh resolution."""
    override = os.environ.get("NANOFRAMES_DIR")
    if override and (Path(override) / "cli.mjs").is_file():
        return str((Path(override) / "cli.mjs").resolve())
    resolve = 'console.log(require("path").dirname(require.resolve("nanoframes/package.json",{paths:[process.argv[1]]})))'
    r = subprocess.run(["node", "-e", resolve, str(ROOT)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"tts_kokoro: no Nanoframes engine for {ROOT}; run: bash {ROOT}/scripts/setup.sh")
    return str(Path(r.stdout.strip()) / "cli.mjs")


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
    who.add_argument("--voice", help="Kokoro voice ID, such as af_heart or bm_george")
    who.add_argument("--speakers", help="JSON speaker map: Kokoro voice IDs by name, one name per script line")
    ap.add_argument("--out", required=True)
    ap.add_argument("--lines", dest="pick", help="only these line numbers, e.g. 2,4")
    ap.add_argument("--lang", help="unused compatibility flag")
    ap.add_argument("--speed", type=float, help="unused compatibility flag")
    a = ap.parse_args()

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
    nf = engine()
    env = dict(os.environ, DO_NOT_TRACK="1")
    out_dir = Path(a.out)
    raw = out_dir / "raw"
    raw.mkdir(parents=True, exist_ok=True)

    import soundfile as sf
    total = 0.0
    with tempfile.TemporaryDirectory(prefix="cleantake-kokoro-") as tmp:
        for i in pick:
            line_file = Path(tmp) / f"line-{i}.txt"
            line_file.write_text(lines[i - 1] + "\n", encoding="utf-8")
            raw_wav = raw / f"t{i}.wav"
            words_json = out_dir / f"t{i}.words.json"
            cmd = ["node", nf, "narrate", str(line_file), "--engine", "kokoro",
                   "--voice", cast[i - 1], "--out", str(raw_wav), "--words", str(words_json)]
            r = subprocess.run(cmd, capture_output=True, text=True, env=env)
            if r.returncode:
                sys.exit(f"tts_kokoro: Nanoframes Kokoro narrate failed on line {i} ({cast[i - 1]}):\n"
                         f"{(r.stdout + r.stderr)[-600:]}")
            x = trim(decode(raw_wav.read_bytes()))
            sf.write(out_dir / f"t{i}.wav", x, SR)
            total += len(x) / SR
            print(f"  t{i}  {cast[i - 1]}  {len(x) / SR:.2f}s  {lines[i - 1][:70]}", file=sys.stderr)
    print("kokoro", "lines", pick, f"total {total:.1f}s →", a.out)


if __name__ == "__main__":
    main()
