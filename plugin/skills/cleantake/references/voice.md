# Voice

Four options: no voice, ElevenLabs (the default when a key exists), Kokoro (free and local, the default when no
key exists), or the user's own recording. Each ends the same way, in the candidate's audio folder:

```text
$PROJECT/audio/<c>/lines.txt       the spoken script, one breath per line; `#` lines are comments
$PROJECT/audio/<c>/subs.txt        the same lines in their real spelling, for captions (only when they differ)
$PROJECT/audio/<c>/speakers.json   roles and voices, only with several speakers
$PROJECT/audio/<c>/t1.wav … tN.wav one 48 kHz mono WAV per line
$PROJECT/audio/<c>/raw/t1.mp3 …      the paid ElevenLabs audio (Kokoro: raw/t1.wav …), kept; `rebuild` remakes the WAVs from it
```

Place each WAV as a timed Hyperframes audio clip with a stable ID, `data-audio-group="voiceover"`, and a
`data-duration` equal to the WAV's length (`tts` and `rebuild` print each one). Without it the engine runs the
clip to the end of the film, and `check` warns `duplicate_audio_track` for every overlap:

```html
<audio id="vo-t1" class="clip" src="../audio/a/t1.wav" data-start="0.4" data-duration="2.31"
       data-track-index="20" data-volume="1" data-audio-group="voiceover"></audio>
```

Author captions against the spoken words. The engine owns playback and mixing. `$PY` and `$HF` come from
`setup.sh`. Commands below run from the subject repository with `T=$SKILL/scripts/tts_elevenlabs.py`,
`K=$SKILL/scripts/tts_kokoro.py`, and `A=$PROJECT/audio/a`.

## Choose the provider

A narrated film never waits for an API key. Use ElevenLabs when `ELEVENLABS_API_KEY` is in the shell or in the
subject repository's `.env` (§ ElevenLabs). Otherwise use Kokoro (§ Kokoro) and say in the report that the voice
is Kokoro because no ElevenLabs key was found. Ask the user only when they locked a specific ElevenLabs voice
(such as Darian or Jan Carbonell) and no key exists: never replace a locked voice silently.

## Write the lines

- One line is one breath, 6–16 words: plain, spoken, present tense (`style.md` § Words).
- Length follows the voice: about 2.6 words per second in English, 2.8 in Spanish. A 60 s film is about
  140 words, not 200. Let the script settle anywhere in the accepted range (`video-types.md` § Length)
  rather than trimming or padding good lines to hit the target exactly.
- Write names the voice will mispronounce as they are said ("kubectl" → "cube control") and put the real
  spelling in `subs.txt`, which the captions use.
- Another language: write the lines in it rather than translating word for word, and pass `--lang es`.
- `$PY "$SKILL/scripts/check_copy.py" "$A/lines.txt"` must pass before any audio is generated.

## No voice

The default for launch teasers. The picture carries the meaning alone: the key points become visible cause →
effect beats with captions of five words or fewer. Skip the rest of this file.

## ElevenLabs

Needs `ELEVENLABS_API_KEY`. Never ask for it in chat and never write it to a file. If the shell lacks it, check
the subject repository's `.env` and load that one value into the command's environment without printing,
copying, or executing the file. If neither has it, use Kokoro (§ Kokoro) unless the user locked an ElevenLabs
voice; then ask them to `export` the key and restart, or to pick another option.

**1. Check the voice.** The default is Darian (`gOupLcAkjEnguROwi4oS`), an American male baritone. Listening to
the shared library costs nothing and needs no key; generating a voice that is not there yet costs credits:

```bash
$PY "$T" auditions                    # every voice already playable on this machine
$PY "$T" auditions --voice Darian     # its sample; generated into the library only if absent
```

The library lives in `~/.cache/cleantake/auditions` and is shared by every project. Never re-audition a cached
voice to check it; `--refresh` is for a voice that really changed. If the voice cannot be reached, say why and
ask which voice to use (§ Other voices).

**2. Sample, then generate.** Try two lines first, then the whole script. Samples go under `out/`, which is
never sealed. Skip the sample when the voice is already settled and its audition is in the library, as with the
default in `default-auto`: a sample bills those lines twice.

```bash
$PY "$T" tts "$A/lines.txt" --voice Darian --lines 1,3 --sample --out "$PROJECT/out/samples/darian"
$PY "$T" tts "$A/lines.txt" --voice Darian --out "$A"
$PY "$T" tts "$A/lines.txt" --voice Darian --lines 2,4 --out "$A"     # redo some lines, numbers kept
```

A 60 s script costs about 900 characters per full pass, so redo single lines with `--lines`. Each run keeps the
provider MP3s in `$A/raw/` and writes a joined `.m4a` to listen to. Only `raw/` is tracked: after a clone,
`$PY "$T" rebuild "$A"` remakes the WAVs for free.

- Models (`--model`): `eleven_v4`, the default and most expressive; `eleven_v4_turbo`, faster and slightly
  flatter; `eleven_multilingual_v2`, steady and older.
- `eleven_v4` reads one audio tag at the start of a line (`[calm]`, `[warm]`, `[short pause]`). Keep it calm,
  never `[excited]`, and keep tags out of captions and `copy.json`.

### Other voices

When the user wants a choice, offer 3–5 voices per speaker from `elevenlabs-voices.json` (name, gender, accent,
delivery), auditioned on the same two lines. Prefer American English when the accent is verified; never guess an
accent from a name.

```bash
$PY "$T" voices --category conversational --gender female --accent american    # curated; no key needed
$PY "$T" voices --account                                                      # what this key can reach
```

Casting has three independent axes, each automatic or locked by the user: speaker count, voice direction
(conversational, narration, character, social, educational, advertisement, entertainment), and specific voices.
Resolve the unlocked ones from the concept, record them in each candidate's `casting`, and tag them AI. In
`default-auto`, do not pass `--speaker-count`, `--voice-direction`, or `--voices` to `init`: those record user
locks. Never silently replace a locked voice. Different voices alone do not make different concepts.

- **Jan Carbonell** (`GWh5CaTULhi0UDAl43n9`; also "Jan" or "AI developer") is the default for a speaker by those
  names. It is a private voice that only the owning account's key reaches; anyone else gets `voice_not_found`.
  Do not substitute another voice for it.
- **Availability.** ElevenLabs' legacy default voices need an account created before March 2026 and expire on
  December 31, 2026. The catalog marks them and names replacements; prefer those. A voice missing from My
  Voices may still be in the marketplace: check `GET /v1/shared-voices?search=<voice_id>` and add only an exact
  match, with the user's approval. `expires_on`, or `sharing.disable_at_unix` for an added marketplace voice,
  is the only removal date; a null means none announced, not permanent.
- `access_scope` in the catalog (`public_marketplace`, `public_default`, `private_account`, `unknown`) is internal.
  Never show it, and never add a private voice ID to the shared catalog without an explicit request.

### Several speakers

`lines.txt` stays spoken text only. Roles go in `$A/speakers.json`, one role per nonblank, noncomment line:

```json
{ "speakers": { "host": "Caleb", "guest": "Maisie" }, "lines": ["host", "guest", "host"] }
```

Values are catalog names, account voice names, or IDs. Pass `--speakers "$A/speakers.json"` instead of
`--voice`. Model, language, and delivery apply to every speaker in one command. Captions use the plain script.

## Kokoro

Free, local, and needs no key or account: the pinned Hyperframes engine's `tts` command with Kokoro-82M. The
default voice is `af_heart` (American English, female, the clearest Kokoro voice). Others: `am_michael`,
`am_adam` (American male), `bf_emma`, `bm_george` (British), `ef_dora` (Spanish); `$HF tts --list` lists them all.

```bash
$PY "$K" "$A/lines.txt" --voice af_heart --out "$A"
$PY "$K" "$A/lines.txt" --voice af_heart --lines 2,4 --out "$A"        # redo some lines, numbers kept
$PY "$K" "$A/lines.txt" --speakers "$A/speakers.json" --out "$A"       # several speakers, Kokoro voice IDs
```

The first run downloads the model (about 340 MB) into `~/.cache/hyperframes/tts`. If the script says
`kokoro-onnx is not installed`, run the install command it prints once (free, into the cleantake environment)
and run it again. There is no audition library and no sample step: a line costs nothing, so listen to the real
lines and redo any with `--lines`. Kokoro ignores ElevenLabs audio tags; keep `[calm]` and similar out of the
lines. For Spanish, use a Spanish voice such as `ef_dora`; `--lang` overrides the language from the voice prefix.

## The user's own recording

The most authentic option: the user explaining their own work.

- Give them `lines.txt` and ask for one file per line (`t1.m4a`, `t2.m4a`, …), recorded in a quiet room with
  the phone about 20 cm away.
- Keep their files in `$A/raw/`, which is tracked; the WAVs are not. Convert each to `$A/tN.wav` and trim
  the edge silence:
  `ffmpeg -i tN.m4a -ac 1 -ar 48000 -af silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse "$A/tN.wav"`.
- For one long take, transcribe it (below), cut at the pauses into one WAV per line, and check each cut's first
  and last word.
- What they actually said is the script now: update `lines.txt` before timing and captions.

## Word timing

Get each line's word times from the engine, so each lead lands on its word (`choreography.md`):

```bash
for w in "$A"/t*.wav; do
  DO_NOT_TRACK=1 "$HF" transcribe "$w" --json --model small.en --dir "$PROJECT/out/words/$(basename "$w" .wav)"
done
# Spanish: --model small --language es
```

Each run writes `transcript.json` into `--dir`; the first downloads the Whisper model. Never pass
`--engine heygen` (`engine.md` § Overrides). Whisper can mishear, so check each word against the script and take
spelling from `subs.txt`. These times are authoring input: the final timing lives in the HTML, and they never
overwrite edits made in the editor. Keep speech clearly audible under any music.
