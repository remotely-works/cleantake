# Example project

The shape every video takes in the projects folder. `video_project.py init` creates it; the files here
are real output from a sealed project, with the content swapped for a plausible subject.

```text
~/Cleantake-projects/acme-sync/acme-sync-explainer/
  .gitignore              written by init; see below
  project.json            brief, locks, casting policy, batches, selection
  README.md               the brief, music attribution, how to read history/
  film.mjs                Nanoframes entry exporting edit/shot-plan.json
  edit/shot-plan.json     authoritative timeline: size, fps, scenes, audio
  edit/speech.json        aligned word timestamps (from nanoframes speech)
  edit/speech-cues.json   native captions and word-anchored cutaways
  scenes/                 sandboxed HTML scenes and optional *-motion.js modules
  page/                   shared styles.css and copied Nanoframes motion.js
  storyboard/             screens.json, captures/*.png, storyboard.figcraft, storyboard.json
  index.html              the editable working composition
  candidates/{a,b,c,d}.html   one file per alternative; only the ones this mode needs
  compositions/
    shared/               scenes reused across candidates
    alternatives/opening/{a,b,c,d}.html   scene-only variants, for a scoped edit
  styles/brand.css        generated from the look or brand pack
  metadata/
    concepts.json         the visible creative brief, one entry per candidate
    casting.json          which casting axes are locked and which are automatic
    attribution.json      music track, licence, and the approval decision that cleared it
    copy.json             every visible on-screen string, for check_copy.py
  audio/<candidate>/
    raw/*.mp3             provider output. Paid. Tracked.
    *.wav                 48 kHz conversions. Free. Ignored.
    speakers.json         role to voice mapping
  captions/               authored caption HTML
  media/product/          captured screens and footage
  media/proof/            the evidence a claim rests on
  assets/fonts/           copied from the package. Ignored.
  assets/screens/         pulled @2x / SVG screens from storyboard.figcraft
  assets/sfx/             copied lossless FLAC sound effects
  history/
    objects/<xx>/<sha256>   every source file, stored once, shared by all batches
    batches/<batch-id>/
      batch.json          the manifest: request, locks, concepts, one hash per file
      <c>-check.json      the engine's real check for that candidate
      renders.json        what was produced and its hashes
    decisions/*.json      every recorded response, human, ai, or test
  out/                    renders and review pages. Ignored.
```

## What is tracked and why

The rule is simple: **keep what you cannot regenerate.**

| Kept | Why |
|---|---|
| authored HTML, styles, metadata | it is the film |
| `history/objects/` and `batches/` | lets any past batch be rebuilt byte for byte |
| `history/decisions/` | a human chose this; nothing can reconstruct that |
| `audio/*/raw/*.mp3` | a paid API call |
| `media/` | captured evidence that may not exist later |

| Dropped | Why |
|---|---|
| `out/` | re-renders from a sealed batch |
| `audio/**/*.wav` | one ffmpeg conversion away from the tracked MP3 |
| `assets/fonts/`, `assets/vendor/` | copied from the package on init |
| `node_modules/` | one engine install serves every project |

A one-minute film with four alternatives lands around 2 MB tracked. The renders that would have made it a
gigabyte stay on disk and out of git.

## Why there is no tarball

An earlier version froze each batch as a full `source.tar.gz`. Narration and captured media are identical
across revisions, so seven batches of one film cost 607 MB, and a single 84 MB archive sat one render away
from GitHub's hard limit.

Now a batch is a **manifest of content hashes**, and each unique file is stored once under
`history/objects/`. Re-sealing a film after changing one scene adds one object. The integrity guarantee is
unchanged: `batch.json` carries a hash per file plus a digest over the whole manifest, and restoring a batch
verifies both.
