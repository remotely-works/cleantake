# Sound Effects & Score-to-Picture Music

Nanoframes ships two local audio libraries with measured metadata:
- **SFX:** 111 mastered 48 kHz lossless FLACs (59 studio ElevenLabs v3 + 52 verified CC0 1.0) indexed in
  `sfx/manifest.json`, plus live CC0 search via `video_project.py sfx search`.
- **Music:** 48 instrumental tracks across 24 styles (30s and 60s cuts) indexed in `music/manifest.json`.

## 1. Cohesive SFX (used in both guided and `default-auto`)

Search, inspect, and copy only the effects the film uses into `$PROJECT/assets/sfx/`:

```bash
# Browse local 111-FLAC library (studio + CC0)
$PY "$SKILL/scripts/video_project.py" sfx list --query click
$PY "$SKILL/scripts/video_project.py" sfx list --source cc0

# Search curated CC0 + live Openverse/Freesound CC0 API
$PY "$SKILL/scripts/video_project.py" sfx search "soft pop" --source all --limit 5

# Fetch a bundled slug or top search match into the project
$PY "$SKILL/scripts/video_project.py" sfx get mac-click --out "$PROJECT/assets/sfx/mac-click.flac"
$PY "$SKILL/scripts/video_project.py" sfx get whoosh-short --out "$PROJECT/assets/sfx/whoosh-short.flac"
$PY "$SKILL/scripts/video_project.py" sfx get ios-pop --out "$PROJECT/assets/sfx/ios-pop.flac"
```

### Placement & mixing rules
- **Align hits to the exact visual frame:** `at = event_frame - round(hit * fps)` using the `hit` timestamp
  printed by `sfx get` / stored in `sfx/manifest.json`. Omit `duration` so the effect plays to its natural tail.
- **Stay in one sonic world per film:** use Mac/iOS UI cues (`mac-click`, `ios-pop`, `pop-soft`, `whoosh-short`,
  `slide`, `chime`) for software demos; avoid mixing gamey synth plucks with sleek UI clicks.
- **Keep repeated staggered cues quiet and velvety:** use `ios-pop`, `pop-soft`, or `picker-tick` at reduced
  `gain` (`0.09–0.14`) so rapid lists never machine-gun.
- **Restraint:** at most one transition sound per scene cut and one heavy accent (`reveal`, `impact`,
  `whoosh-deep`) per film. Silence between events lets the narration breathe.

## 2. Score-to-Picture Music (always opt-in / ask before adding)

**Rule:** Never add background music without explicit human approval (including in `default-auto`). A
user-named track or explicit music request counts as approval; record it with `decide --context music` and in
`metadata/attribution.json`.

When music **is** approved, never pick a track from the brief alone—score after watching **Rough 1**
(picture + voice only):

1. Inspect Rough 1 frames and voice pace.
2. Filter Nanoframes' `music/manifest.json` on four axes:
   - `visualFit`: matches the actual rendered frames (`saas-demo`, `developer-tool`, `warm-editorial`, etc.).
   - `energy` (`1–5`): matches visual pace (`2` calm editorial, `3` mid-tempo pocket, `4–5` bold launch).
   - `voiceFit`: use `"high"` under narrated explainers so instruments stay out of the vocal mid-range.
   - `avoidFor`: skip mismatched genres (e.g. no `bossa-nova` or `corporate-pop` on a modern developer tool).
3. Shortlist 2–3 tracks (`modern-tech-pocket-60s`, `ambient-tech-60s`, `warm-indie-groove-60s`,
   `chamber-pulse-60s`, `lofi-hiphop-60s`), pick the best match, and copy/fade it into `assets/music/` so it
   fades in smoothly (~0.6s) and fades out over the final 1.5–2.0s.
4. Set `gain` conservatively (`0.10–0.16`, ~12–15 dB under narration) and optionally nudge major scene cuts a
   few frames toward `barSeconds`.
