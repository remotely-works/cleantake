# Voice

Four options. Every one ends in the same place: a folder `vo/<voice>/` with `t1.wav … tN.wav` (48 kHz mono, one per
line of `vo/lines.txt`). Keep scripts/cast maps under the video project's metadata/casts/ and generated sound
under assets/audio/. Place WAVs as Hyperframes audio clips with stable IDs, start/duration/track attributes,
and captions authored against the spoken words. The framework owns playback and mixing.

`$PY`, `$KPY` and `$HF` come from `scripts/setup.sh`'s last lines.

The examples retain `vo/` as short notation for per-line narration. In new video projects, substitute
`$PROJECT/metadata/casts/<candidate>/lines.txt` for `vo/lines.txt`, and put speaker/caption text beside it.
Substitute `$PROJECT/assets/audio/<candidate>/<voice>/` for each `vo/<voice>/` output or audition folder.
Keep all referenced sound inside assets/audio/ so the source archive retains it. Prefix helper scripts with
`$SKILL/` when the subject is a different repository. Do not create a stray vo/ directory in the subject root.

## Writing `vo/lines.txt`

- One line = one breath, 6–16 words. Plain, spoken, present tense (style.md → Words). `#` lines are comments.
- Run `python3 scripts/check_copy.py vo/lines.txt` — it must PASS.
- Length follows the voice: ~2.6 words/s in English, ~2.8 in Spanish. A 60 s explainer is ~140 words, not 200.
- Product names the voice will mispronounce: spell them as said in the line ("Notion" is fine, "kubectl" →
  "cube control") and keep a `vo/subs.txt` with the same lines in their real spelling; use that spelling in
  the authored captions instead of the phonetic speech script.

## None — music and sound only

Default for launch teasers. The picture has to carry the meaning alone: the three key things become three visible
cause → effect beats with ≤ 5-word captions. Skip the rest of this file.

## ElevenLabs — best quality (paid, the user's key)

Needs `ELEVENLABS_API_KEY` in the user's environment. **Never ask for the key in chat, never write it to a file.**
Before declaring the key missing, check whether the user supplied it in an existing project `.env`. If so,
load only `ELEVENLABS_API_KEY` into the command's process environment without printing or copying it; do not
execute the `.env` file. The CLI itself reads the process environment. If neither source has the key, tell the
user to run `export ELEVENLABS_API_KEY=…` in their shell and restart the session, or pick another voice option.

### Choose voices and speakers

A speaker is a role in the script; a voice is the ElevenLabs voice assigned to it. Speaker count, voice direction
(conversational, narration, character, social, educational, advertisement, entertainment), and specific voices
are **independently automatic or user-locked**. Do not force a hands-off user through three manual decisions.
Resolve unlocked axes from the concept and record them. Ask only about missing consequential choices or
conflicts. Allow any number of speakers for interviews, dialogue, or character scenes. A locked host voice can
coexist with automatic guest casting; two locked speakers can coexist with automatic voice direction/voices.

Keep metadata/casting.json as policy and each candidate's resolved cast in its concept and speaker map. Never
silently replace a locked voice. Use contextual auditions when the user wants voice alternatives; automatic
casting is an AI decision, not human taste. Voice differences alone do not make four video concepts.

Use [`elevenlabs-voices.json`](elevenlabs-voices.json) for the shortlist. It has voice IDs, gender, accent,
delivery notes and library links across conversational, narration, characters, social media, educational,
advertisement and entertainment styles. Each style has male and female choices, including verified American
English choices. Some voices suit several styles. These are recommendations, not rigid roles.

For a **Jan**, **Jan Carbonell** or **AI developer** speaker, use **Jan Carbonell**
(`GWh5CaTULhi0UDAl43n9`) by default unless the user selects another voice. All three names resolve to the
same voice. It is a private account voice: it works only with the owning account's API key, which the team
shares separately, and returns `voice_not_found` for anyone else. Do not search the public marketplace or
substitute another voice when the key cannot reach it. Accent, gender, language and delivery are unverified;
do not infer them from a name.

```bash
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --voice Jan --out vo/jan
# --voice "Jan Carbonell" and --voice "AI developer" select the same voice.
$PY scripts/tts_elevenlabs.py voices --account           # every voice this key can actually reach
```

Any other personal voice works the same way: pass its ID. Add it to the catalog only if the team shares the
account that owns it.

Prefer American English when the accent is verified; offer British voices for contrast. Do not guess an
unverified accent. Show 3–5 relevant choices per speaker with name, gender, accent and delivery notes. Let the
user choose any catalog voice or a voice from their account. In `default-auto` mode, choose any unspecified voices and record the cast.

**Availability:** ElevenLabs says its legacy default voices require an account created before March 2026 and
expire on December 31, 2026. The catalog marks them and includes current Voice Library replacements. Prefer
replacements for new projects; add them to **My Voices** through the catalog links if the account requires it.
Plan limits can apply. Catalog replacement accents were verified by exact ID through the authenticated
shared-voices API. A voice missing from My Voices can still be valid in the marketplace: check
`GET /v1/shared-voices?search=<voice_id>` before calling it invalid. Add only exact matches, with the user's
approval, and verify the added ID before generating audio. Never silently replace a selected voice.

The catalog records `expires_on` when ElevenLabs announces a date. For marketplace voices, check the added
voice's `sharing.disable_at_unix` for a removal date. A null expiry means no announced date, not permanent
availability. `marketplace_notice_period_days` is a removal notice period; do not turn it into an expiry date.
Audition before rendering the full script.

```bash
$PY scripts/tts_elevenlabs.py voices                              # curated choices; no key needed
$PY scripts/tts_elevenlabs.py voices --category conversational --gender female --accent american
$PY scripts/tts_elevenlabs.py voices --json                       # IDs and metadata as JSON
$PY scripts/tts_elevenlabs.py voices --account                    # user's account voices; needs key
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --voice Maisie --lines 1,3 --sample --out vo/aud/maisie
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --voice Maisie --out vo/maisie
```

### Internal access labels

`access_scope` is internal metadata. Do not show it in voice shortlists, the brief, subtitles or the film:

- `public_marketplace`: from the public ElevenLabs Voice Library, even after adding it to My Voices.
- `public_default`: an ElevenLabs premade voice; not a personal voice, with separate legacy access limits.
- `private_account`: an unshared voice owned by the current account; not portable to another account.
- `unknown`: provider evidence does not establish its origin; do not guess that it is private.

The catalog has 12 marketplace voices, 16 public defaults and one private account voice. Listing a private
voice neither makes it public nor grants another account access to it.
`voices --account --json` classifies account voices for internal inspection. It uses exact marketplace matches
for uncataloged shared voices, not account membership or the `professional` category. A copied voice can report
`sharing.enabled_in_library=false` while its original is publicly listed. Private IDs stay in account output
or the film's local cast; do not add them to the reusable shared catalog without an explicit request.
Access scope is separate from current availability, plan limits and `expires_on`.

### Several speakers

Keep `vo/lines.txt` as spoken text only: no speaker labels. Put roles and assignments in `vo/speakers.json`:

```json
{
  "speakers": {
    "host": "Caleb",
    "guest": "Maisie",
    "character": "10NkTYmU7tSz3Kkl3Lex"
  },
  "lines": ["host", "guest", "character", "host"]
}
```

Values in `speakers` can be catalog names, account voice names or voice IDs. `lines` has exactly one role per
nonblank, noncomment line in `vo/lines.txt`, in the same order. A voice can serve more than one role. Every role
must be defined. Keep this map in sync when editing the script.

```bash
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --speakers vo/speakers.json --lines 1,2 --sample --out vo/aud/cast
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --speakers vo/speakers.json --out vo/cast
# Redo selected lines without changing their original numbers or assigned voices:
$PY scripts/tts_elevenlabs.py tts vo/lines.txt --speakers vo/speakers.json --lines 2,4 --out vo/cast
```

`--voice` and `--speakers` are mutually exclusive. Both use the same per-line TTS path. Several speakers produce
`vo/cast/t1.wav … tN.wav` and `vo/cast/cast.m4a`; the single-speaker layout stays unchanged. Optionally align
`vo/cast` with `narration.py align`. Captions and word timing use the plain script, not role names.
This is line-by-line speech, not a native dialogue-model request. Model, language and delivery settings apply
to every speaker in that command.

- Models: `eleven_v4` (default — most expressive), `eleven_v4_turbo` (faster, cheaper, slightly flatter),
  `eleven_multilingual_v2` (steady, older). Pass `--model`.
- v4 reads audio tags inside the text (`[calm]`, `[warm]`, `[short pause]`). One at the start of a line at most;
  calm, never `[excited]`. Remove tags from `copy.json` subtitles.
- **Audition from the shared library first.** It lives in `~/.cache/cleantake/auditions` (or `$CLEANTAKE_CACHE`)
  and is shared by every project on this machine, so a voice you have heard before costs nothing to hear again.
  Listing it needs no API key.

  ```bash
  $PY scripts/tts_elevenlabs.py auditions                 # every voice you can play right now
  $PY scripts/tts_elevenlabs.py auditions --voice Caleb   # its path; generates into the library only if absent
  ```

  Never re-audition a cached voice to "check" it. `--refresh` exists for when a voice genuinely changed, and
  it costs credits.
- Audition 3–5 choices per speaker on the same two lines; play the joined `.m4a` files and let the user pick.
  Start with calm, mid-pace delivery. Allow brighter social, ad and character reads when the user wants them;
  the visual house style still applies.
- Credits: a 60 s script is ~900 characters per full pass. Re-render single lines with `--lines` instead of
  the whole script.
- Spanish or another language: write the lines in that language (don't translate word for word) and pass
  `--lang es`.

## Kokoro — free, local, good

`scripts/setup.sh --kokoro` once (downloads ~350 MB of model files to `~/.cache/kokoro`).

```bash
$KPY scripts/narration.py tts vo/lines.txt --voice af_heart --lang en-us --lines 1,3 --sample --out vo/aud
$KPY scripts/narration.py tts vo/lines.txt --voice af_heart --lang en-us --out vo/af_heart
```

Good starting voices — English US: `af_heart`, `af_bella`, `am_michael`; English UK: `bf_emma`, `bm_george`;
Spanish (`--lang es`): `ef_dora`, `em_alex`. Audition three.

## Your own recording

Best for authenticity: the user's own voice explaining their own thing.

- Give the user `vo/lines.txt` and ask for **one file per line** (`t1.m4a`, `t2.m4a`, …) recorded in a quiet room,
  phone held 20 cm away. Any format works.
- Convert: `ffmpeg -i tN.m4a -ac 1 -ar 48000 vo/me/tN.wav` for each, then trim edge silence
  (`-af silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse`).
- For one long take, first convert it to a temporary t1.wav and use `narration.py align` to find spoken boundaries.
  Cut at the pauses with ffmpeg into one WAV per actual script line. Check each cut's first and last word.
- Whatever they actually said is the script now: update `vo/lines.txt` to match before alignment and captions.

## Then, for every voice

```bash
# Optional local word alignment; setup.sh --align installs faster-whisper.
$PY scripts/narration.py align vo/<voice> --lang en --lead 0.5 --gap 0.45 --out metadata/voice-plan.json
```

The alignment JSON has each line's local words, suggested start, and measured duration. Whisper may mishear;
check the real recording and correct captions. First use downloads the selected model; `--model tiny` is a
smaller smoke check. This plan is authoring input only. Put final timing in HTML; never apply it over Studio
edits automatically. Use the installed Hyperframes caption/audio contracts and keep speech audible under music.
The film's length follows the voice and readable holds. No onetake helper is required.
