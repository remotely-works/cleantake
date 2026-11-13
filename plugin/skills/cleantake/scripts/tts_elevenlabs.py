#!/usr/bin/env python3
"""tts_elevenlabs.py — ElevenLabs narration for a cleantake film, one WAV per script line.

One line of lines.txt = one spoken line → <out>/raw/t<i>.mp3 (the paid provider audio, kept) and <out>/t<i>.wav
(48 kHz mono, edge silence trimmed), plus a joined .m4a to listen to. In a project, lines.txt and <out> are both
$PROJECT/audio/<candidate>/ (references/voice.md). `rebuild` remakes the WAVs from raw/ without calling the API.

  export ELEVENLABS_API_KEY=...                                    # the user's own key; never written anywhere
  $PY tts_elevenlabs.py auditions                                  # the shared library: what you can play right now
  $PY tts_elevenlabs.py auditions --voice Caleb                    # its path; generates only if absent
  $PY tts_elevenlabs.py voices                                     # curated voices: name · id · styles
  $PY tts_elevenlabs.py voices --account                           # the account's voices: name · id · labels
  $PY tts_elevenlabs.py tts "$A/lines.txt" --voice Darian --lines 1,3 --sample --out "$PROJECT/out/samples/darian"
  $PY tts_elevenlabs.py tts "$A/lines.txt" --voice Darian --out "$A"                 # every line
  $PY tts_elevenlabs.py tts "$A/lines.txt" --voice Darian --lines 2,4 --out "$A"     # redo some lines
  $PY tts_elevenlabs.py rebuild "$A"                                                  # WAVs from raw/, free

Auditions are cached in ~/.cache/cleantake/auditions (or $CLEANTAKE_CACHE), shared by every project on this
machine. Check there before paying to re-audition a voice you have already heard.

--model defaults to eleven_v4 (most expressive); eleven_v4_turbo is faster and cheaper, eleven_multilingual_v2
the steady older option. v4 takes delivery cues as audio tags inside the line ([calm], [warm]) — use them sparingly.
"""
import argparse, json, os, re, subprocess, sys, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

API = "https://api.elevenlabs.io/v1"
SR = 48000
CATALOG = Path(__file__).resolve().parent.parent / "references" / "elevenlabs-voices.json"


def catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))["voices"]


def key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    if not k:
        sys.exit("tts_elevenlabs: no ELEVENLABS_API_KEY in this shell (the skill never asks for the key itself). "
                 "Narrate free instead: $PY \"$SKILL/scripts/tts_kokoro.py\" lines.txt --voice af_heart --out <dir> "
                 "(references/voice.md § Kokoro)")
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
    for x in catalog():
        if v.lower() in [name.lower() for name in [x["name"], *x.get("aliases", [])]]:
            return x["voice_id"], x["name"].lower()
    for x in voices():
        if x["name"].lower() == v.lower() or x["name"].lower().startswith(v.lower() + " "):
            return x["voice_id"], x["name"].split()[0].lower()
    sys.exit(f"tts_elevenlabs: no voice named '{v}' — run `voices` or `voices --account` to list them")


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


def voice_access_scope(v):
    """Internal origin label; being in My Voices does not make a voice private."""
    if v.get("category") == "premade":
        return "public_default"
    sharing = v.get("sharing") or {}
    vid = sharing.get("original_voice_id") or v["voice_id"]
    for x in catalog():
        if x["voice_id"] == vid:
            return x["access_scope"]
    if v.get("is_owner") is True and (not sharing or sharing.get("status") == "disabled"):
        return "private_account"
    # Copied voices can report enabled_in_library=false even when their original is public.
    data = json.loads(call("/shared-voices?" + urllib.parse.urlencode({"search": vid})))
    if any(x["voice_id"] == vid for x in data["voices"]):
        return "public_marketplace"
    return "unknown"  # Do not guess private ownership for unverified or restricted shares.


def cmd_voices(a):
    if a.account:
        entries = voices()
    else:
        entries = [x for x in catalog() if (not a.category or a.category in x["categories"])
                   and (not a.gender or a.gender == x["gender"])
                   and (not a.accent or a.accent == x["accent"])]
    if a.json:
        if a.account:
            entries = [dict(x, access_scope=voice_access_scope(x)) for x in entries]
        print(json.dumps(entries, indent=2))
        return
    for x in entries:
        labels = ", ".join(str(v) for v in (x.get("labels") or {}).values() if v) if a.account else \
            " · ".join([x["gender"], x["accent"] or "accent unverified", ", ".join(x["categories"])])
        if not a.account and x.get("expires_on"):
            labels += f" · expires {x['expires_on']}"
        print(f"{x['name'][:28]:28}  {x['voice_id']}  {labels}")


def cast(a, lines):
    """Keep speaker assignments separate from spoken text and subtitle lines."""
    if a.voice:
        vid, name = resolve_voice(a.voice)
        return [(vid, name)] * len(lines), name
    try:
        data = json.loads(Path(a.speakers).read_text(encoding="utf-8"))
        speakers, assignments = data["speakers"], data["lines"]
        if not isinstance(speakers, dict) or not speakers or \
                not all(isinstance(k, str) and isinstance(v, str) and v for k, v in speakers.items()):
            raise ValueError("speakers must map speaker names to voice names or IDs")
        if not isinstance(assignments, list) or len(assignments) != len(lines):
            raise ValueError("lines must have one speaker name per nonblank, noncomment script line")
        for i, speaker in enumerate(assignments, 1):
            if not isinstance(speaker, str) or speaker not in speakers:
                raise ValueError(f"line {i}: unknown speaker {speaker!r}")
    except (OSError, ValueError, KeyError, TypeError) as e:
        sys.exit(f"tts_elevenlabs: invalid speaker map {a.speakers}: {e}")
    resolved = {speaker: resolve_voice(speakers[speaker]) for speaker in dict.fromkeys(assignments)}
    return [(resolved[s][0], s) for s in assignments], "cast"


def cmd_tts(a):
    import numpy as np, soundfile as sf
    lines = read_lines(a.lines)
    if not lines:
        sys.exit("tts_elevenlabs: script has no spoken lines")
    try:
        pick = [int(i) for i in a.pick.split(",")] if a.pick else list(range(1, len(lines) + 1))
        if any(i < 1 or i > len(lines) for i in pick):
            raise ValueError(f"line numbers must be between 1 and {len(lines)}")
    except ValueError as e:
        sys.exit(f"tts_elevenlabs: invalid --lines: {e}")
    assignments, vname = cast(a, lines)
    key()  # Fail before making output folders when the key is missing.
    os.makedirs(a.out, exist_ok=True)
    settings = {k: v for k, v in dict(stability=a.stability, similarity_boost=a.similarity, speed=a.speed).items() if v is not None}
    parts, durs = [], []
    for i in pick:
        vid, speaker = assignments[i - 1]
        body = {"text": lines[i - 1], "model_id": a.model}
        if settings:
            body["voice_settings"] = settings
        if a.lang:
            body["language_code"] = a.lang
        mp3 = call(f"/text-to-speech/{vid}?output_format=mp3_44100_128", body)
        x = trim(decode(mp3))
        durs.append(len(x) / SR)
        if not a.sample:
            raw = Path(a.out) / "raw"
            raw.mkdir(exist_ok=True)
            (raw / f"t{i}.mp3").write_bytes(mp3)
            (raw / f"t{i}.wav").unlink(missing_ok=True)  # a Kokoro take of this line is now stale
            sf.write(os.path.join(a.out, f"t{i}.wav"), x, SR)
        parts += [x, np.zeros(int(0.45 * SR), np.float32)]
        print(f"  t{i}  {speaker}  {durs[-1]:.2f}s  {lines[i - 1][:70]}", file=sys.stderr)
    wav = os.path.join(a.out, f"{vname}.wav")
    sf.write(wav, np.concatenate(parts), SR)
    subprocess.run(["ffmpeg", "-v", "quiet", "-y", "-i", wav, "-c:a", "aac", "-b:a", "160k", wav[:-4] + ".m4a"], check=True)
    os.remove(wav)
    print(vname, a.model, "lines", pick, f"total {sum(durs):.1f}s →", wav[:-4] + ".m4a")


def cmd_rebuild(a):
    """Remake every <out>/t<i>.wav from the audio kept in <out>/raw/ (ElevenLabs MP3 or Kokoro WAV), without calling the API."""
    import soundfile as sf
    raw = sorted((f for f in Path(a.out, "raw").glob("t*") if f.suffix in (".mp3", ".wav")), key=lambda f: int(f.stem[1:]))
    stems = [f.stem for f in raw]
    if len(stems) != len(set(stems)):
        sys.exit(f"tts_elevenlabs: {Path(a.out, 'raw')} has both an .mp3 and a .wav for one line; delete the stale one and rerun")
    if not raw:
        sys.exit(f"tts_elevenlabs: no provider audio in {Path(a.out, 'raw')}")
    for mp3 in raw:
        x = trim(decode(mp3.read_bytes()))
        sf.write(Path(a.out, f"{mp3.stem}.wav"), x, SR)
        print(f"  {mp3.stem}  {len(x) / SR:.2f}s", file=sys.stderr)


def library():
    """Auditions live beside the venv, shared by every project on this machine.

    One audition per voice is enough forever: the same two lines, the same model. Regenerating
    them per video project is a paid call that buys nothing, so look here before spending.
    """
    return Path(os.environ.get("CLEANTAKE_CACHE") or Path.home() / ".cache/cleantake") / "auditions"


def cmd_auditions(a):
    root = library()
    index = root / "auditions.json"
    known = {}
    if index.is_file():
        for entry in json.loads(index.read_text(encoding="utf-8")).get("voices", []):
            known[entry["name"].lower()] = entry

    if not a.voice:
        if not known:
            sys.exit(f"tts_elevenlabs: no audition library at {root}; make one with `auditions --voice <name>`")
        rows = sorted(known.values(), key=lambda e: e["name"].lower())
        for e in rows:
            path = root / e.get("audio", "")
            mark = " " if path.is_file() else "?"
            print(f"{mark} {e['name']:<16} {e.get('gender') or '-':<10} {e.get('accent') or '-':<10} "
                  f"{','.join(e.get('categories') or []) or '-':<42} {path if path.is_file() else 'audio missing'}")
        print(f"\n{sum(1 for e in rows if (root / e.get('audio', '')).is_file())} of {len(rows)} playable · {root}",
              file=sys.stderr)
        return

    entry = known.get(a.voice.lower()) or next(
        (e for e in known.values() if a.voice.lower() in [n.lower() for n in [e["name"], *e.get("aliases", [])]]
         or e.get("voice_id") == a.voice), None)
    cached = (root / entry["audio"]) if entry and entry.get("audio") else None
    if cached and cached.is_file() and not a.refresh:
        print(cached)
        return

    # Not in the library: generate once, into the library, then report the path.
    voice_id, name = resolve_voice(a.voice)
    lines_file = root / "lines.txt"
    if not lines_file.is_file():
        sys.exit(f"tts_elevenlabs: no audition script at {lines_file}; add two short lines to it first")
    out = root / name
    out.mkdir(parents=True, exist_ok=True)
    args = argparse.Namespace(lines=str(lines_file), voice=a.voice, speakers=None, out=str(out),
                              model=a.model, pick=None, sample=True, lang=a.lang,
                              stability=None, similarity=None, speed=None)
    cmd_tts(args)
    produced = out / f"{name}.m4a"
    record = {"name": name if not entry else entry["name"], "voice_id": voice_id,
              "audio": f"{name}/{name}.m4a", "model": a.model,
              "generated_at": datetime.now(timezone.utc).isoformat()}
    data = json.loads(index.read_text(encoding="utf-8")) if index.is_file() else {"voices": []}
    data["voices"] = [e for e in data.get("voices", []) if e.get("voice_id") != voice_id] + [{**(entry or {}), **record}]
    index.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(produced)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    au = sub.add_parser("auditions", help="the shared audition library; generates only what is missing")
    au.add_argument("--voice", help="print this voice's audition path, generating it only if absent")
    au.add_argument("--refresh", action="store_true", help="regenerate even when one is cached (costs credits)")
    au.add_argument("--model", default="eleven_v4")
    au.add_argument("--lang")
    au.set_defaults(fn=cmd_auditions)
    v = sub.add_parser("voices", help="curated choices; no API key needed")
    v.add_argument("--account", action="store_true", help="list the account's voices instead (needs API key)")
    v.add_argument("--json", action="store_true", help="print internal voice metadata as JSON")
    v.add_argument("--category", choices=["conversational", "narration", "characters", "social_media", "educational", "advertisement", "entertainment"])
    v.add_argument("--gender", choices=["male", "female"])
    v.add_argument("--accent", choices=["american", "british"])
    v.set_defaults(fn=cmd_voices)
    t = sub.add_parser("tts")
    t.add_argument("lines")
    voice = t.add_mutually_exclusive_group(required=True)
    voice.add_argument("--voice", help="catalog/account voice name or voice ID")
    voice.add_argument("--speakers", help="JSON speaker map: speakers by name, one assignment per script line")
    t.add_argument("--out", required=True); t.add_argument("--model", default="eleven_v4")
    t.add_argument("--lines", dest="pick", help="only these line numbers, e.g. 2,4")
    t.add_argument("--sample", action="store_true", help="audition: write only the joined m4a")
    t.add_argument("--lang", help="ISO 639-1 code to force a language, e.g. es")
    t.add_argument("--stability", type=float); t.add_argument("--similarity", type=float); t.add_argument("--speed", type=float)
    t.set_defaults(fn=cmd_tts)
    r = sub.add_parser("rebuild", help="remake the WAVs from the provider audio in <out>/raw/; no API key needed")
    r.add_argument("out")
    r.set_defaults(fn=cmd_rebuild)
    a = ap.parse_args(); a.fn(a)


if __name__ == "__main__":
    main()
