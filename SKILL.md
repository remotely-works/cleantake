---
name: cleantake
description: "Make a clean, Notion-style motion video about the current project — an explainer, launch teaser, feature walkthrough or social short — that shows someone why they should use it. Asks four quick questions first (light or dark, type of video, step-by-step or autopilot, which voice: none, ElevenLabs v4, local Kokoro or your own recording), then builds the film from the real product with the onetake engine: three concepts to pick from, a storyboard, stills, a draft, a 4K final. Always sans-serif, calm, lots of white space, no hype. Never commits or touches the project's git history. Use for: make a video for this project / repo / app / skill / tool, promo or demo video, explainer video, launch video, a video to convince someone to use it, a short for social, 'hazme un vídeo de este proyecto'."
license: MIT (cleantake's own files). The onetake engine it fetches is PolyForm Noncommercial 1.0.0.
---

# cleantake

A video about the project the user is in, made to convince someone to use it. Calm, clear, Notion-like. The
craft — concepts, carried beats, real UI, motion library, shutter-blur render, sound, the slideshow oracle —
is **onetake** (github.com/feitangyuan/onetake, © Patrick, noncommercial). cleantake adds the intake, a fixed
house style, the voice options, checkpoints and a strict no-commit workspace.

## Always

- **Never commit.** No `git add`, `commit`, `stash`, `checkout`, `reset`, branch or push in the user's project, and
  no edits to its tracked files. All work lives in `<project>/.cleantake/`, which is excluded locally (step 0) so
  it never shows up in `git status`.
- **The style is fixed**: `references/style.md`. Read it before the first concept and re-read its *cringe test*
  before every checkpoint. It overrides anything in onetake about looks.
- **Never ask for an API key in chat or write one to a file.** ElevenLabs reads `ELEVENLABS_API_KEY` from the
  environment; if it's missing, say how to set it and offer the other voices.
- **Talk like the style**: short, plain, in the user's language. Show, don't narrate the process.
- The user's videos are noncommercial; don't raise licensing.

## 0 · Setup (silent unless something is missing)

```bash
SKILL=<this skill's directory>
bash $SKILL/scripts/setup.sh            # add --kokoro if the user picks Kokoro
```

Its last three lines give `ONETAKE=…`, `PY=…`, `KPY=…`; use them for every command below. onetake's docs write
`python3 scripts/x.py` — run that as `$PY $ONETAKE/scripts/x.py`. First run installs packages and Chromium (a few
minutes); say so in one line before starting it.

Workspace, in the project root:

```bash
mkdir -p .cleantake
[ -d .git ] && (grep -qxF '.cleantake/' .git/info/exclude 2>/dev/null || echo '.cleantake/' >> .git/info/exclude)
```

Then read `$ONETAKE/SKILL.md` once in full — it is the protocol below, in more depth. Read onetake's
`references/` files when a step points to them, not all up front.

## 1 · Intake — four questions, one round

Parse the invocation first: anything already said ("dark", "teaser", "autopilot", "no voice", "elevenlabs",
"in Spanish", "vertical") answers its question, so don't ask it again. Ask the rest in **one** AskUserQuestion call:

1. **Theme** — *Light* (white page, near-black type) · *Dark* (graphite page, soft white type) · *Product colours*
   (the Notion page with the product's own accent colour).
2. **Type** — *Explainer* (45–75 s, voice, how it works) · *Launch teaser* (15–25 s, music, no voice) ·
   *Feature walkthrough* (30–60 s, one feature in the real UI) · *Social short* (15–30 s, vertical 9:16).
   Details and arcs: `references/video-types.md`.
3. **Pace** — *Checkpoints (Recommended)*: stop for a yes at brief + concepts, storyboard, stills, draft and before
   the 4K final · *Autopilot*: decide everything, stop only if blocked, show the finished draft.
4. **Voice** — *None* (music and sound) · *ElevenLabs v4* (best, needs your key) · *Kokoro* (free, runs locally) ·
   *My own voice* (you record the lines). Mark the type's default as Recommended. Details: `references/voice.md`.

Language: use the language the user is writing in; state it in the brief so they can change it.

## 2 · Understand the subject

Before any concept, know the product as a user would. Read the README, docs, landing page or `package.json` /
`pyproject.toml` / `SKILL.md`, the main entry points, any screenshots, CHANGELOG for a walkthrough. If it has a UI,
run it or open its site and take screenshots into `.cleantake/shots/` (onetake §4 rebuilds the UI from them). If
it's a CLI or library, the "UI" is the terminal and the editor: capture real commands and real output.

Write `.cleantake/brief.md`, ≤ 15 lines:

- **One line**: what it is, in words a stranger understands.
- **For**: who would use it, and the moment they need it.
- **Before**: the concrete pain without it (something you can *show*).
- **Three key things**: each a cause → effect seen in the real product, with where it lives (file, command, screen).
- **Proof**: one real number or real output.
- **Ask**: the install command / URL / next step for the end card.
- **Film**: type · theme · voice · language · length · frame (16:9 or 9:16).

Product-colours theme: `$PY $ONETAKE/scripts/look.py from-shot .cleantake/shots/*.png --faces $SKILL/looks/notion-<light|dark>.json --out .cleantake/look-product.json`,
then keep only its `accent`/`accent2` on top of the Notion look (style.md → Colour) and `look.py check` it.

## 3 · Concepts — checkpoint 1

onetake §2, with one change: **the look is not a variable**. Write three concepts that differ in their central
idea (one element that transforms, one camera move through scale, a before/after, a chain of causes, a document
that builds itself…), each shaped by the type's arc. For each: the hook frame, what carries every boundary, how
the three key things appear. Never the onetake template's story by default. Drop any concept that fails the
cringe test.

**Checkpoint 1** (Checkpoints mode): show the brief (compact) and the three concepts, recommend one, ask which.
Autopilot: pick the strongest, note why in one line, continue.

## 4 · Storyboard and words — checkpoint 2

onetake §3: the beat sheet in `.cleantake/<film>/beats.md` (`t · beat · what moves · what is still · what carries
into the next`). Vary shot lengths ≥ 4×, at least one ≥ 1.2 s hold, carry every boundary.

All words in two files: `copy.json` (every on-screen string) and, with a voice, `vo/lines.txt`. Then:

```bash
python3 $SKILL/scripts/check_copy.py .cleantake/<film>/copy.json .cleantake/<film>/vo/lines.txt   # --max-words 7 for 9:16
```

Fix until PASS. With a voice: audition now (`references/voice.md`) — 3–5 voices on the same two lines — then
render the chosen one and run `words` / `plan`; beats are re-timed onto the words.

**Checkpoint 2**: the beat sheet as a short table, the narration script, the audition files to play. Ask for a yes
or changes.

## 5 · Build and stills — checkpoint 3

onetake §4–5. In `.cleantake/<film>/`: copy `$SKILL/templates/notion.html` as `comp.html`, plus
`$ONETAKE/lib/motion.js` (and `lib/ui_kit.js` for a rebuilt UI). The starter has the house pieces on the look's
tokens (page, blocks, to-dos, callout, code chip, cursor, subtitles, end card), the `CALM` springs and onetake's
render contract. Its demo beats only prove the wiring — delete them and write the concept's own. Read
`$ONETAKE/templates/comp.html` for patterns the starter lacks (footage frames, sims, staccato), but keep its
colours and faces out. Apply the look:

```bash
$PY $ONETAKE/scripts/look.py apply $SKILL/looks/notion-<light|dark>.json .cleantake/<film>/comp.html --text-from .cleantake/<film>/copy.json
```

(or `.cleantake/look-product.json`). Use only the look's tokens and faces — style.md lists the moves to prefer and
the ones to avoid. For 9:16, author at 1080×1920 and pass `--width 1080 --height 1920` to every render/stills call.

```bash
$PY $ONETAKE/scripts/probe.py .cleantake/<film>/comp.html
$PY $ONETAKE/scripts/stills.py .cleantake/<film>/comp.html --times <one per beat> --out .cleantake/<film>/stills.png
```

Look at the stills yourself first (Read the PNG) against style.md and the cringe test; fix before showing.

**Checkpoint 3**: the contact sheet. Changes here are cheap; say so.

## 6 · Sound, draft, verify — checkpoint 4

onetake §7 (quiet palette per style.md → Sound; royalty-free music only) and §6 draft render, then §8 verify:

```bash
$PY $ONETAKE/scripts/render.py .cleantake/<film>/comp.html --out .cleantake/<film>/out/draft.mp4 --sfx .cleantake/<film>/mix.wav
$PY $ONETAKE/scripts/verify_promo.py .cleantake/<film>/out/draft.mp4 --comp .cleantake/<film>/comp.html --shots <times>
```

Fix failing legs (a narrated film's audio leg failing is structural — onetake explains). Burn subtitles in for
explainer, walkthrough and social short.

**Checkpoint 4**: open the draft for the user (`open .cleantake/<film>/out/draft.mp4`), with the verify summary in
two lines. Ask for a yes or notes; iterate from the step the note belongs to.

## 7 · Final — checkpoint 5

Estimate the 4K60 render time from the draft's `.render.json` and say it, then ask before starting (Autopilot
asks here too — it's the one long, expensive step).

```bash
$PY $ONETAKE/scripts/render.py .cleantake/<film>/comp.html --final --out .cleantake/<film>/out/<name>.mp4 --sfx .cleantake/<film>/mix.wav
```

Deliver: the path, length, size, and one line on what it shows. Offer to copy it somewhere outside the project
(Desktop, Movies). Never move it into the tracked tree.

## If the user gives a reference clip

Then onetake §1 is a hard rule: deconstruct it with `analyze_ref.py` before concepts, and match its rhythm numbers
— but keep cleantake's look, not the reference's.

## Files

| path | what |
|---|---|
| `references/style.md` | the house style: tokens, type, layout, motion, words, sound, the cringe test |
| `references/video-types.md` | explainer · launch teaser · feature walkthrough · social short: length, frame, arc |
| `references/voice.md` | none · ElevenLabs v4 · Kokoro · own recording → onetake's narration pipeline |
| `looks/notion-light.json`, `looks/notion-dark.json` | the two looks, in onetake's look format (`look.py apply / check`) |
| `templates/notion.html` | starter composition: house pieces on the look tokens, `CALM` springs, a carried end card |
| `scripts/setup.sh` | finds or fetches onetake (pinned), builds the venv, checks tools; `--kokoro`, `--latest` |
| `scripts/tts_elevenlabs.py` | ElevenLabs voices and narration in onetake's `vo/<voice>/t<i>.wav` layout |
| `scripts/check_copy.py` | the no-cringe oracle for on-screen copy and narration (EN + ES) |
