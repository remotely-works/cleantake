#!/usr/bin/env python3
"""check_copy.py — the no-cringe oracle for a film's words, run before any frame is shown.

Reads the on-screen copy (copy.json: a list or any nesting of dicts/lists of strings) and the narration
(lines.txt, one VO line per line). Fails hype words, exclamation marks, shouting, emoji and opener clichés,
but not code such as `!=` or `CONTRACT.md`; warns on on-screen lines too long to read in a beat. English and Spanish.

  python3 check_copy.py metadata/copy.json audio/a/lines.txt
  python3 check_copy.py copy.json --max-words 7          # tighter on-screen limit (social shorts)

Exit 1 on any FAIL. A word that is the product's real name or a quoted feature can be allowed with --allow.
"""
import argparse, json, re, sys, unicodedata

HYPE = [
    # English
    r"introducing", r"revolutioni[sz]\w*", r"game[- ]?chang\w*", r"unlock\w*", r"unleash\w*", r"supercharg\w*",
    r"next[- ]level", r"seamless(ly)?", r"effortless(ly)?", r"cutting[- ]edge", r"state[- ]of[- ]the[- ]art",
    r"the future of", r"say goodbye to", r"meet your new", r"magic(al|ally)?", r"blazing(ly)?[- ]fast",
    r"powerful", r"empower\w*", r"elevate\w*", r"transform your", r"ultimate", r"best[- ]in[- ]class",
    r"world[- ]class", r"robust", r"leverag\w*", r"harness\w*", r"delve\w*", r"10x", r"mind[- ]blow\w*",
    r"imagine a world", r"what if i told you", r"but wait", r"look no further", r"like never before",
    r"take .{1,20} to the next level", r"it'?s not just", r"in today'?s fast[- ]paced",
    # Español
    r"revoluci[oó]n\w*", r"incre[ií]ble\w*", r"descubre", r"el futuro de", r"nunca antes", r"potencia tus?",
    r"lleva tus? .{1,20} al siguiente nivel", r"siguiente nivel", r"sin esfuerzo", r"de otro nivel",
    r"m[aá]gic[oa]s?", r"potente", r"imagina un mundo", r"no es solo", r"di adi[oó]s a", r"conoce a tu nuev[oa]",
]
OPENERS = [r"^(are you )?tired of", r"^ever (wish|wonder)\w*", r"^(struggling|frustrated) with", r"^\w+ just got (better|easier)",
           r"^¿(cansad[oa]|harto|harta) de", r"^¿alguna vez"]
SHOUT = re.compile(r"(?<![$\w./{-])\b([A-ZÁÉÍÓÚÑ]{4,})\b(?![.=(/:][\w\"'$/{.~])")
EXCLAMATION = re.compile(r"(?<=[\w)\"'”’])!+(?=$|[\s\"'”’).,;:?])")
ACRONYMS = {"API", "CLI", "SDK", "HTML", "CSS", "JSON", "HTTP", "HTTPS", "URL", "UI", "UX", "AI", "IA", "LLM", "MCP",
            "PDF", "CSV", "SQL", "GPU", "CPU", "RAM", "SSD", "MVP", "CRM", "SaaS", "README", "TODO", "OAUTH", "JWT"}


def strings(node):
    if isinstance(node, str):
        yield node
    elif isinstance(node, dict):
        for v in node.values():
            yield from strings(v)
    elif isinstance(node, list):
        for v in node:
            yield from strings(v)


TYPOGRAPHIC_MARKS = {0x2713, 0x2714, 0x2717, 0x2718}


def is_emoji(ch):
    o = ord(ch)
    if o in TYPOGRAPHIC_MARKS:
        return False
    return (0x1F000 <= o <= 0x1FAFF) or (0x2600 <= o <= 0x27BF and unicodedata.category(ch) == "So") or o in (0x2B50, 0x2B55, 0xFE0F)


def check(text, where, allow, max_words, screen):
    fails, warns, low = [], [], text.lower()
    for pat in HYPE:
        m = re.search(r"\b" + pat + r"\b", low)
        if m and m.group(0) not in allow:
            fails.append(f"hype '{m.group(0)}'")
    for pat in OPENERS:
        if re.search(pat, low.strip()):
            fails.append("cliché opener")
    if EXCLAMATION.search(text) or "¡" in text:
        fails.append("exclamation mark")
    if any(is_emoji(c) for c in text):
        fails.append("emoji")
    shout = [w for w in SHOUT.findall(text) if w not in ACRONYMS and w.lower() not in allow]
    if shout:
        fails.append(f"shouting {' '.join(shout)}")
    if text.count("…") + text.count("...") > 1:
        warns.append("trailing ellipses")
    n = len(text.split())
    if screen and n > max_words:
        warns.append(f"{n} words on screen (≤ {max_words} reads in a beat)")
    return [(where, "FAIL", f, text) for f in fails] + [(where, "warn", w, text) for w in warns]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+", help="copy.json (on screen) and/or *.txt (narration, one line each)")
    ap.add_argument("--max-words", type=int, default=9)
    ap.add_argument("--allow", default="", help="comma-separated words that are real names here, e.g. magic,unlock")
    a = ap.parse_args()
    allow = {w.strip().lower() for w in a.allow.split(",") if w.strip()}
    rows = []
    for f in a.files:
        if f.endswith(".json"):
            for i, s in enumerate(strings(json.load(open(f, encoding="utf-8")))):
                if s.strip():
                    rows += check(s, f"{f}#{i}", allow, a.max_words, screen=True)
        else:
            for i, s in enumerate(open(f, encoding="utf-8"), 1):
                if s.strip() and not s.lstrip().startswith("#"):
                    rows += check(s.strip(), f"{f}:{i}", allow, a.max_words, screen=False)
    for where, kind, what, text in rows:
        print(f"{kind:4}  {where:24}  {what:34}  “{text[:60]}”")
    nf = sum(r[1] == "FAIL" for r in rows)
    print(f"copy: {'FAIL' if nf else 'PASS'} — {nf} fail, {len(rows) - nf} warn")
    sys.exit(1 if nf else 0)


if __name__ == "__main__":
    main()
