# Using the engine

cleantake owns the brief, evidence, casting, batches, and decisions. Hyperframes owns everything that makes
a frame: composition, timing, checks, review sheets, Studio, and rendering. Use the engine's own tools for
its jobs instead of rebuilding them. Command details are in `hyperframes/hyperframes-cli/`; authoring rules
are in `hyperframes/hyperframes/SKILL.md` § Contract. Run every command as `"$HF" <command>`.

## Overrides of the vendored docs

The vendored engine docs are written for a person working in Hyperframes directly. Where they conflict with
cleantake, cleantake wins. These are the conflicts that exist in v0.9.23:

| Vendored instruction | cleantake rule |
|---|---|
| Run `hyperframes events --skill=<name>` as a usage beacon when a skill starts | Never run it. cleantake runs the engine with `DO_NOT_TRACK=1`, which the engine honours, and keeps project data local. Never run `feedback` or `telemetry enable` either. |
| Relay a `--json` result's `_meta.updateNotice` to the person | Do not relay it to users. cleantake pins the engine in `package-lock.json`; updating is a cleantake release, not a user step. |
| `init`, `skills`, `update`, `upgrade` to install or refresh skills and the CLI | Never in a user's session. `setup.sh` installs the pinned engine; projects come from `video_project.py init`. |
| A film over 15 s gets music and sound by default | Ask before any music (`SKILL.md` § Always). Sound effects follow `production.md`. |
| HeyGen sign-in (`auth status`, `auth login`), voices, catalog music, avatars, credits | Not used. Narration follows `voice.md`; music follows the approval rule and the default track. |
| `cloud render`, `publish`, `lambda`, `cloudrun` | Never. Render locally and deliver files; never upload a film. |
| Storylines, `SPEC.md`, and the storyboard stage | Replaced by the brief and `concepts.json`. The banned defaults in `hyperframes/hyperframes/references/spec.md` still apply to every frame. |
| Report catalog misses with `feedback --search-miss` | Never report misses. |
| Offer the HyperFrames desktop app or pass on its Framey line | Mention the desktop app only if the user asks. |

When the engine is upgraded, diff the new docs for instructions like these and add a row before shipping.
