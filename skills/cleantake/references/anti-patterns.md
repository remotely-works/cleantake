# Anti-patterns

Every row is a real failure from a real production run, with the correction that worked. Read this before
authoring, and again before presenting. Most of these pass native checks, which is exactly why they are here.

## Authoring

| Don't | Instead |
|---|---|
| Style a sub-composition root with a class selector | Style it by **ID inside its own `<template>`**. The engine rejects root-class selectors outright. |
| Put scene root rules in the host stylesheet | Put them in the scene's `<template>`. Host rules silently do not reach imported scene roots, so the check passes and the render is wrong. |
| Select themed panels by style-attribute substring | Use explicit classes. Animation reserializes inline styles and the selector stops matching mid-timeline. |
| Keep captions at the composition root | Keep each scene's captions inside that scene. |
| Carve the music bed against a hand-maintained list of speech clips | Give every speech clip one `data-audio-group="voiceover"` and carve against that group. |
| Assume every candidate has the same scene hosts | Inspect the actual hosts before a scene-scoped edit. One candidate having an `opening` host does not mean all four do. |
| Render with `--composition candidates/b.html` | Check and render **the same rebased index**. Preflight resolves `data-composition-src` from the project root, so the two entry paths disagree. |
| Insert a logo automatically before the title | Author brand assets into the concept. An auto-inserted logo reads as a bare introductory boundary. |
| Apply a reference document's page decoration across every scene | Treat a brand pack as a reference. White, black, real product UI, and footage are all valid. |

## Verification

| Don't | Instead |
|---|---|
| Trust a passing native check as proof the film is right | Watch the rendered MP4 and its scene midpoints. Checks have passed on films with wrong on-screen text and missing contrast treatments. |
| Copy-check only headlines and captions | Extract **every** visible string. A plain string holding `{h(n)}` instead of an f-string shipped wrong labels through a passing layout check. |
| Rewrite real identifiers to satisfy the copy checker | Use `--allow`. Shell variables and quoted code are facts, not shouting. |
| Merge the engine's stderr into `check --json` | Keep them in separate files. GPU diagnostics on stderr break JSON parsing. |
| Parse FFmpeg loudness output with `json.loads` on stderr | Use `JSONDecoder.raw_decode`. Progress lines follow the JSON object. |
| Re-render after a parsing or tooling failure | Fix the parser. A failed read of a result is not a failed render, and narration costs money. |
| Delete or re-run a batch that already passed | Keep passed results and resume from the correct parent. |

## Process

| Don't | Instead |
|---|---|
| Declare credentials missing after checking only the shell | Check the project `.env` first. Load the one value into the child process; never print, copy, or execute the file. |
| Start a detached browser job with the inherited temp dir | Set a stable `TMPDIR`, `TMP`, and `TEMP`. Puppeteer fails `mkdtemp` with `ENOENT` once the calling tool exits. |
| Guess the engine executable under `dist/` | Use `node_modules/.bin/hyperframes`, or read the package's `bin` field. |
| Pass code to another runtime through a nested shell string | Use a subprocess argument array. Quoting breaks silently. |
| Read a path you assumed exists | Use only discovered or documented paths. |
| Select a winner from the alternatives | Present them all with no recommendation. Only a human response is a selection. |
| Record an automatic choice as a human one | Tag it `--actor-kind ai`. Invent no reason; write "not supplied". |
| Add background music because the film feels empty | Ask first, every time, including in `default-auto`. |
| Re-audition a voice you have already heard | Check `tts_elevenlabs.py auditions` first. The library is shared across projects and costs nothing to replay. |
