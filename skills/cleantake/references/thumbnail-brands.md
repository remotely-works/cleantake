# Thumbnail brand direction

Resolve the thumbnail's brand before composing it, after reviewing the completed film. Use the subject's
identity, not the directory where cleantake happens to run. This changes the thumbnail only; it does not
retheme the film. Keep the shared rules in `thumbnails.md`: large title, relevant supporting visuals, no
people or flashy backgrounds unless explicitly requested.

## Resolution order

Apply the first matching row:

| Evidence | Thumbnail reference |
|---|---|
| The user explicitly chose a brand, custom pack, or generic treatment | That choice; keep existing locks |
| The subject is Hindsight, including `remotely-works/hindsight` | Hindsight |
| The subject repository belongs to the GitHub organization `remotely-works` | Remotely |
| None of these applies, or the request is generic and unrelated to those subjects | Generic |

Hindsight wins over the organization match. Notion is an explicit reference choice, not the fallback for an
unrelated repository. A light theme does not imply Notion. An explicit Notion request can override automatic
repository matching, just like any other user-selected brand.

Read the brief, existing user choices, and the actual subject repository. Use `git -C <subject-repo> remote
get-url origin` to verify its GitHub identity. Normalize HTTPS and SSH URLs to `owner/repository`, dropping
`.git`, and compare the owner exactly, without case sensitivity. A substring, folder name, or mention of
Remotely in a README is not organization membership. Do not print credentials embedded in a remote URL.
For a fork, a verified canonical `upstream` can establish the subject's identity; do not infer it from an
unrelated secondary remote. If repository evidence is absent, use the stated subject when clear; otherwise
use generic rather than guess. An unrelated generic request inside a branded checkout still uses generic.

Read the matching pack's `README.md` and look tokens. Respect its actual fonts and asset rights. Preserve
an explicit theme; otherwise use the project's theme as a starting point. Do not force every thumbnail into
one light or dark treatment when the user has not locked it.

## Recognisable characteristics

Use one strong brand cue with the title, not every component the pack ships. A logo alone is not enough.
The film's real payoff remains the hook; brand furniture supports it.

| Reference | Typography and palette | Supporting visual language |
|---|---|---|
| **Hindsight** | Inter SemiBold 600 title; JetBrains Mono for real code, times, and hashes. Warm off-white `#fbfbfa` with ink `#37352f`, or the pack's dark neutrals. | One quiet activity/trace row, a real human/agent contribution grid, or a restrained dusk-sky accent. No avatars. Keep the product's compact document feel and generous outer margins. |
| **Notion** | Inter SemiBold 600 title; Geist Mono for code. White or warm-white page, warm near-black `#37352f`, hairline rules, sparse blue emphasis. | One relevant document block, checklist, database-like row, or simple line illustration. Keep it spacious and document-like, not a pile of nested cards. |
| **Remotely** | Roobert SemiBold **600** title; Inter Regular **400** supporting text. Neutral white/black treatments; purple `#5047e2` is an optional restrained accent. | Clear editorial hierarchy, generous space, and a relevant product visual or simple illustration. Integrate the supplied logo only when it helps recognition. |
| **Generic** | The bundled Inter pairing and neutral look, with a large high-contrast title. | A quiet background and one useful visual, or a text-led cover. No borrowed brand marks or invented brand cues. |

### Hindsight

Read `../assets/brands/hindsight/README.md`. Prefer a content-led cue when the film supplies one. A contribution
grid must use real evidence, not invented activity counts. A trace row can use role labels and actual text
without portraits or avatar chips.

Violet `#6e56cf` means agent-authored work; warm grey means human-authored work; amber means mixed work.
Do not spend those semantic colours on arbitrary decoration. Blue is for links/focus. A dusk-sky treatment
must stay quiet and leave the title clear; the no-flashy-background rule still applies. Do not combine sky,
activity rows, and a heatmap in one cover. Use the real mark and lowercase `hindsight` lockup if a logo helps.

### Notion

Read `../assets/brands/notion/README.md`. This pack is a document-style reference, not an official Notion
identity kit. It has no Notion logo, wordmark, or proprietary typeface. Do not fabricate them or imply
Notion produced the video. For a video whose subject is actually Notion, use authorised real assets when
needed; do not reconstruct a logo with the image generator.

### Remotely

Read `../assets/brands/remotely/README.md`. Use the full bundled Roobert SemiBold font, not synthetic bold,
a PDF subset, or a heavier guessed weight. Inter body text stays Regular 400. Use actual supplied SVG marks
without changing their proportions; do not ask an image generator to redraw them.

The old PDF's pink/lilac background and accent stripe are not official brand identity. Do not use them as
automatic thumbnail backgrounds. White, black, or other quiet concept-led treatments are valid. The brand
does not override the default ban on people or flashy backgrounds.

## Prepare the selected reference

The agent does this automatically as part of the post-render pass. No new dependency or manual user step
is needed. `brand.py` prepares fonts, licences, CSS, and brand assets without replacing authored HTML:

```bash
$PY "$SKILL/scripts/brand.py" --brand hindsight --theme light --out "$PROJECT/thumbnails/a"
```

Use `--brand remotely` or `--brand notion` for those references. For generic, omit `--brand`; do not pass a
nonexistent `--brand generic`. Preserve `--brand-dir` for an explicit custom reference. Repeat for each
candidate's own thumbnail directory, using the resolved theme. Preparing assets is not a finished design.

Link `styles/brand.css` from that thumbnail's `index.html`. It supplies `--display`, `--display-weight`,
`--text`, and palette variables. Use the actual title font in authored CSS, not just in the prompt. New
supporting images go in that thumbnail's `assets/`. Keep official logos and precise typography out of the
image generator; composite the real files in HTML after generation.

Record the resolved reference and evidence in `thumbnails/<candidate>/metadata/brand-choice.json`, for example:

```json
{
  "brand": "hindsight",
  "selection": "repository",
  "repository": "remotely-works/hindsight",
  "reason": "Hindsight subject takes precedence over the Remotely organization match."
}
```

Use `selection: "explicit"` only for an actual user choice, or `"generic"` for the fallback. Record no
credential-bearing URL. The existing thumbnail command archives this metadata, the generated prompt,
fonts, licences, and artwork with the thumbnail sources. Do not alter a previously presented batch.

## Adapt the image-generation prompt

Resolve the selected profile into the shared template in `thumbnails.md` before generating any art:

- Replace `{reference palette}` with the selected pack's actual colours and background treatment.
- Replace `{brand visual language}` with one relevant cue from the profile, or omit it if none helps.
- Keep `{headline}` tied to the completed film's strongest verified payoff, not a generic brand slogan.
- Retain the no-people, no-flashy-background, no-generated-text, and no-fabricated-proof constraints.

The final thumbnail must be recognisable through type, palette, spacing, and a useful brand cue, not just a
logo stamp or the word "branded" in a prompt. Check this at full size and 320 pixels wide after rendering.
