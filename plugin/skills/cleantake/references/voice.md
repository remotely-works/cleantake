# Narration, Casting & Word-Aligned Captions

CleanTake uses **Nanoframes' built-in narration pipeline** (`node "$NF" narrate` + `node "$NF" speech`) as the
primary path, keeping CleanTake's three independent casting axes (speaker count, direction, voices) and local
audition discipline.

## 1. Primary path: `nanoframes narrate` (ElevenLabs `eleven_v3` + Kokoro fallback)

List curated voices (no API key required):

```bash
node "$NF" narrate --voices
```

Synthesize one beat file at a time with built-in `--words` timestamps, then import into `edit/speech.json`:

```bash
# Automatically uses CleanTake Cloud's managed org voice proxy when logged in (zero local API key),
# or falls back to local Nanoframes ElevenLabs / Kokoro when logged out (pass --local or --cloud to force).
$PY "$SKILL/scripts/video_project.py" narrate "$PROJECT/media/narration/01-hook.txt" \
  --out "$PROJECT/media/narration/01-hook.wav" \
  --voice sarah \
  --stability natural \
  --words "$PROJECT/media/narration/01-hook.words.json"

node "$NF" speech "media/narration/01-hook.wav" \
  --dir "$PROJECT" \
  --words "$PROJECT/media/narration/01-hook.words.json"
```

- **Default engine:** ElevenLabs `eleven_v3` when `ELEVENLABS_API_KEY` (or `ELEVENLABS_BASE_URL`) is set in
  the child process. Supports restrained inline emotional audio tags (`[warmly]`, `[confident]`, `[curious]`,
  `[reassuring]`, `[calmly]`, `[short pause]`, `[thoughtful]` — 1–2 tags per beat). Tags are automatically
  stripped from `--words` captions and from Kokoro/macOS `say` fallbacks.
- **Offline fallback:** When no ElevenLabs key is set (or `--engine kokoro` is passed), Nanoframes uses free
  local **Kokoro** (`af_heart`, `bm_george`, etc., cached under `~/.cache/nanoframes/kokoro`). Never stop only
  because an API key is missing.
- **Custom voice IDs:** Any raw ElevenLabs voice ID (such as Darian `gOupLcAkjEnguROwi4oS`) can be passed
  directly to `--voice`.

## 2. Captions & word-anchored cutaways (`edit/speech-cues.json`)

After placing narration clips in `edit/shot-plan.json`'s `audio` array (using exact frame offsets and clip
durations measured with `ffprobe`), inspect output word timing:

```bash
node "$NF" inspect "$PROJECT/film.mjs" --words
```

Enable sentence/phrase captions in `$PROJECT/edit/speech-cues.json`:

```json
{
  "captions": true,
  "cutaways": []
}
```

Style `.nf-caption` and `.nf-cutaway` in `page/styles.css`. Keep captions readable at high contrast above the
bottom-edge `.video-progress` bar.

## 3. Casting policy & multi-line helper scripts

- Record casting locks (`speaker_count`, `direction`, `voices`) in `metadata/casting.json` via `init`.
- Tag agent-chosen voices as AI, never human taste.
- Legacy per-line scripts (`scripts/tts_elevenlabs.py` and `scripts/tts_kokoro.py`) remain available for
  auditioning cached voices (`$PY "$SKILL/scripts/tts_elevenlabs.py" auditions`) or rebuilding normalized WAVs.
- Keep spoken scripts concise: **≤ 2.0 words/sec** so animations, pauses, and SFX have room to land.
