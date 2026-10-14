# Vendored Hyperframes skills

These are upstream documentation skills from [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes),
copied in so the package is self-contained. cleantake does not maintain them. `skills-lock.json` records the
source path and content hash of each one.

Only the five cleantake actually uses are here. The upstream repo ships about twenty.

| Skill | Read it for |
|---|---|
| `hyperframes-core` | composition shape, `data-start`/`data-duration`, tracks, sub-compositions, determinism |
| `hyperframes-animation` | GSAP timelines registered on `window.__timelines`, easing, transitions |
| `hyperframes-audio` | `data-audio-group`, `data-fx-carve`, `data-automation`, ducking speech against a bed |
| `hyperframes-cli` | `check`, `render`, `preview`, `compare`, lint and validate |
| `hyperframes-studio` | the preview server and project layout conventions |

Read the relevant one before authoring composition HTML or using an unfamiliar command. The renderer itself is
the pinned `hyperframes` npm package, installed by `scripts/setup.sh`; these files are docs, not code.

To refresh, copy the directory from a current upstream checkout and update the hash in `skills-lock.json`.
