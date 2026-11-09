# Vendored Hyperframes skills

These are upstream documentation skills from [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes),
copied in so the package is self-contained. cleantake does not maintain them. `skills-lock.json` records the
source path, upstream release, and content hash of each one.

Only the three cleantake actually uses are here. The upstream repo ships seven. Links to the others
(`/hyperframes-registry`, `/remotion-to-hyperframes`) point outside this package.

| Skill | Read it for |
|---|---|
| `hyperframes` | composition shape, `data-start`/`data-duration`, tracks, sub-compositions, GSAP timelines on `window.__timelines`, motion, sound, determinism |
| `hyperframes-cli` | `check`, `render`, `preview`, `snapshot`, `compare`, lint and validate |
| `media-use` | `references/mixing.md` for `data-audio-group`, ducking and the voiceover carve; `audio/references/tts.md` for Kokoro and other voices |

Read the relevant one before authoring composition HTML or using an unfamiliar command. The renderer itself is
the pinned `hyperframes` npm package, installed by `scripts/setup.sh`; these files are docs, not code.

cleantake's overrides of these docs (telemetry, update notices, HeyGen, cloud, music defaults) are in
`../engine.md` § Overrides. Read that table before following any vendored instruction that installs, signs in,
uploads, or sends data.

To refresh after changing the pinned `hyperframes` version, copy `node_modules/hyperframes/dist/skills/<skill>/`
for each skill above over its folder here, keep `media-use/.gitignore`, recompute each `computedHash` with the
method recorded in `skills-lock.json`, and diff the docs for new instructions that need an override row.
