#!/usr/bin/env python3
"""tts_elevenlabs.py — ElevenLabs narration in the layout onetake's vo_tools.py reads.

One line of lines.txt = one VO line → <out>/t<i>.wav (48 kHz mono, edge silence trimmed), plus a joined
<out>/<voice>.m4a to listen to. After this, onetake's `vo_tools.py words / plan / subs` run on <out> unchanged.

  export ELEVENLABS_API_KEY=...                                    # the user's own key; never written anywhere
  $PY tts_elevenlabs.py voices                                     # the account's voices: name · id · labels
  $PY tts_elevenlabs.py tts vo/lines.txt --voice Rachel --out vo/rachel --sample     # audition: one joined m4a
  $PY tts_elevenlabs.py tts vo/lines.txt --voice Rachel --out vo/rachel              # every line
  $PY tts_elevenlabs.py tts vo/lines.txt --voice <id> --lines 2,4 --out vo/rachel    # redo some lines

--model defaults to eleven_v4 (most expressive); eleven_v4_turbo is faster and cheaper, eleven_multilingual_v2
the steady older option. v4 takes delivery cues as audio tags inside the line ([calm], [warm]) — use them sparingly.
"""
import argparse, json, os, re, subprocess, sys, urllib.error, urllib.request

API = "https://api.elevenlabs.io/v1"
SR = 48000


def key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    if not k:
        sys.exit("tts_elevenlabs: set ELEVENLABS_API_KEY in your shell first (the skill never asks for the key itself)")
    return k


def call(path, body=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body else None,
                                 headers={"xi-api-key": key(), "Content-Type": "application/json"},
                                 method="POST" if body else "GET")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:400]
        hint = {401: "the key was rejected", 402: "out of credits", 404: "no such voice", 429: "rate limited — retry"}.get(e.code, "")
        sys.exit(f"tts_elevenlabs: HTTP {e.code} {hint}\n{detail}")


def voices():
    return json.loads(call("/voices"))["voices"]


def resolve_voice(v):
    if re.fullmatch(r"[A-Za-z0-9]{20}", v):
        return v, v
    for x in voices():
        if x["name"].lower() == v.lower() or x["name"].lower().startswith(v.lower() + " "):
            return x["voice_id"], x["name"].split()[0].lower()
    sys.exit(f"tts_elevenlabs: no voice named '{v}' — run `voices` to list them")


def read_lines(p):
    return [l.strip() for l in open(p, encoding="utf-8") if l.strip() and not l.lstrip().startswith("#")]


def decode(mp3):
    """mp3 bytes → float32 mono at 48 kHz."""
    import numpy as np
    out = subprocess.run(["ffmpeg", "-v", "quiet", "-i", "pipe:0", "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
                         input=mp3, capture_output=True, check=True).stdout
    return np.frombuffer(out, np.float32).copy()


def trim(x, thr=10 ** (-45 / 20), pad=0.03):
    import numpy as np
    loud = np.flatnonzero(np.abs(x) > thr)
    if not len(loud):
        return x
    a, b = max(0, loud[0] - int(pad * SR)), min(len(x), loud[-1] + int(pad * SR))
    return x[a:b]


def cmd_voices(a):
    for x in sorted(voices(), key=lambda x: x["name"]):
        labels = ", ".join(f"{v}" for v in (x.get("labels") or {}).values() if v)
        print(f"{x['name'][:28]:28}  {x['voice_id']}  {labels}")


def cmd_tts(a):
    import numpy as np, soundfile as sf
    vid, vname = resolve_voice(a.voice)
    lines = read_lines(a.lines)
    pick = [int(i) for i in a.pick.split(",")] if a.pick else list(range(1, len(lines) + 1))
    os.makedirs(a.out, exist_ok=True)
    settings = {k: v for k, v in dict(stability=a.stability, similarity_boost=a.similarity, speed=a.speed).items() if v is not None}
    parts, durs = [], []
    for i in pick:
        body = {"text": lines[i - 1], "model_id": a.model}
        if settings:
            body["voice_settings"] = settings
        if a.lang:
            body["language_code"] = a.lang
        x = trim(decode(call(f"/text-to-speech/{vid}?output_format=mp3_44100_128", body)))
        durs.append(len(x) / SR)
        if not a.sample:
            sf.write(os.path.join(a.out, f"t{i}.wav"), x, SR)
        parts += [x, np.zeros(int(0.45 * SR), np.float32)]
        print(f"  t{i}  {durs[-1]:.2f}s  {lines[i - 1][:70]}", file=sys.stderr)
    wav = os.path.join(a.out, f"{vname}.wav")
    sf.write(wav, np.concatenate(parts), SR)
    subprocess.run(["ffmpeg", "-v", "quiet", "-y", "-i", wav, "-c:a", "aac", "-b:a", "160k", wav[:-4] + ".m4a"], check=True)
    os.remove(wav)
    print(vname, a.model, "lines", pick, f"total {sum(durs):.1f}s →", wav[:-4] + ".m4a")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("voices").set_defaults(fn=cmd_voices)
    t = sub.add_parser("tts")
    t.add_argument("lines"); t.add_argument("--voice", required=True, help="voice name or id")
    t.add_argument("--out", required=True); t.add_argument("--model", default="eleven_v4")
    t.add_argument("--lines", dest="pick", help="only these line numbers, e.g. 2,4")
    t.add_argument("--sample", action="store_true", help="audition: write only the joined m4a")
    t.add_argument("--lang", help="ISO 639-1 code to force a language, e.g. es")
    t.add_argument("--stability", type=float); t.add_argument("--similarity", type=float); t.add_argument("--speed", type=float)
    t.set_defaults(fn=cmd_tts)
    a = ap.parse_args(); a.fn(a)


if __name__ == "__main__":
    main()
