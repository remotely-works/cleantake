# Voice

Four options. Every one ends in the same place: a folder `vo/<voice>/` with `t1.wav … tN.wav` (48 kHz mono, one per
line of `vo/lines.txt`). From there onetake's narration pipeline takes over unchanged — word times, line plan,
subtitles, beats that sit on words (onetake `references/product-demo.md` §4).

`$PY`, `$KPY` and `$ONETAKE` come from `scripts/setup.sh`'s last lines.

## Writing `vo/lines.txt`

- One line = one breath, 6–16 words. Plain, spoken, present tense (style.md → Words). `#` lines are comments.
- Run `python3 scripts/check_copy.py vo/lines.txt` — it must PASS.
- Length follows the voice: ~2.6 words/s in English, ~2.8 in Spanish. A 60 s explainer is ~140 words, not 200.
- Product names the voice will mispronounce: spell them as said in the line ("Notion" is fine, "kubectl" →
  "cube control") and keep a `vo/subs.txt` with the same lines in their real spelling; pass that file to
  `vo_tools.py subs` instead of `lines.txt`.

## None — music and sound only

Default for launch teasers. The picture has to carry the meaning alone: the three key things become three visible
cause → effect beats with ≤ 5-word captions. Skip the rest of this file.

## ElevenLabs — best quality (paid, the user's key)

Needs `ELEVENLABS_API_KEY` in the user's environment. **Never ask for the key in chat, never write it to a file.**
If it's missing, tell the user to run `export ELEVENLABS_API_KEY=…` in their shell (or add it to their shell
profile) and restart the session, or pick another voice option.

```bash
$PY scripts/tts_elevenlabs.py voices                                              # their library: name · id · labels
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --voice <name> --lines 1,3 --sample --out vo/aud/<name>   # audition
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --voice <name> --out vo/<name>      # all lines once picked
```

- Models: `eleven_v4` (default — most expressive), `eleven_v4_turbo` (faster, cheaper, slightly flatter),
  `eleven_multilingual_v2` (steady, older). Pass `--model`.
- v4 reads audio tags inside the text (`[calm]`, `[warm]`, `[short pause]`). One at the start of a line at most;
  calm, never `[excited]`. Remove tags from `copy.json` subtitles.
- Audition 3–5 voices on the same two lines; play the joined `.m4a` files and let the user pick. Suggest calm,
  mid-pace, conversational voices; skip "announcer" and "trailer" voices.
- Credits: a 60 s script is ~900 characters per full pass. Re-render single lines with `--lines` instead of
  the whole script.
- Spanish or another language: write the lines in that language (don't translate word for word) and pass
  `--lang es`.

## Kokoro — free, local, good

`scripts/setup.sh --kokoro` once (downloads ~350 MB of model files to `~/.cache/kokoro`).

```bash
$KPY $ONETAKE/scripts/vo_tools.py tts vo/lines.txt --voice af_heart --lang en-us --lines 1,3 --sample --out vo/aud
$KPY $ONETAKE/scripts/vo_tools.py tts vo/lines.txt --voice af_heart --lang en-us --out vo/af_heart
```

Good starting voices — English US: `af_heart`, `af_bella`, `am_michael`; English UK: `bf_emma`, `bm_george`;
Spanish (`--lang es`): `ef_dora`, `em_alex`. Audition three.

## Your own recording

Best for authenticity: the user's own voice explaining their own thing.

- Give the user `vo/lines.txt` and ask for **one file per line** (`t1.m4a`, `t2.m4a`, …) recorded in a quiet room,
  phone held 20 cm away. Any format works.
- Convert: `ffmpeg -i tN.m4a -ac 1 -ar 48000 vo/me/tN.wav` for each, then trim edge silence
  (`-af silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse`).
- One long take instead: run onetake's `vo_tools.py words` on it to find the line boundaries, then cut at the pauses
  between lines with ffmpeg into `t1.wav … tN.wav`. Check the cuts by listening to the first and last word of each.
- Whatever they actually said is the script now: update `vo/lines.txt` to match before running `words` / `subs`.

## Then, for every voice

```bash
$PY $ONETAKE/scripts/vo_tools.py words vo/<voice> --lang en --lines vo/lines.txt
$PY $ONETAKE/scripts/vo_tools.py plan  vo/<voice> --lead 0.5 --breath 0.45
$PY $ONETAKE/scripts/vo_tools.py subs  vo/lines.txt vo/<voice> --max 42        # --max 28 for 9:16
```

Beats are authored on `words.json` (`T.OPEN: 15.3, // "open"`). The film's length follows the voice.
