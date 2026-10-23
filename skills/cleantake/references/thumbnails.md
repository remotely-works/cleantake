# Post-render thumbnails

A thumbnail is the still image that invites someone to play a completed film. It is not the opening scene.
Make one for every rendered candidate, after watching that candidate. This is a required agent step, not a
manual task for the user. Do not ask the user to choose a frame or run the thumbnail command.
Resolve the thumbnail-only brand and prepare its assets using `thumbnail-brands.md` before composing it.
Explicit choices win; otherwise Hindsight takes precedence over the Remotely organization match, with a
generic fallback. Notion is an explicit reference choice, not the generic default.

## Creative pass

1. Watch the completed MP4, including its ending. Find its strongest payoff, proof, or reveal. Sample across
   the whole film; the first title and an arbitrary middle frame are not defaults.
2. Choose one clear visual promise. Record the film timestamps that support it and a short reason. Use real
   film frames, product assets, or a new arrangement of those assets. Do not invent a result or expose private data.
3. Compose a still in `thumbnails/<candidate>/index.html`. Keep new assets under that candidate's directory.
   Use shipped local fonts. Give the root the film's aspect ratio, a one-second duration, and `data-no-timeline`.
   All content must be complete at time zero. Do not add motion, audio, remote assets, or a template wrapper.
4. Run the thumbnail command below. It freezes the authored source and captures it with Hyperframes, then
   exports a full-size JPG beside the candidate MP4. It rejects wrong aspect ratios and nearly uniform images.
5. Inspect the JPG at full size and at about 320 pixels wide. Check the hook, copy, contrast, crop, and factual
   accuracy. Use the copy checker for every visible string. Technical checks do not prove creative quality.
   If it needs revision, keep the presented batch unchanged and seal a new batch.

Every thumbnail needs a large, visible title. One strong payoff beats a collage of every feature. Design it
after reviewing the film, then finalise the matching three-second title/index opening with the same title,
visual assets, and brand direction. See `opening-and-progress.md`. If that changes the working composition,
seal a new batch and render it before presentation. Budget the opening inside the requested total length.
The first-frame packager remains a fallback; it does not create or hold the opening for three seconds.

## Visual direction and image generation

- Default to a calm, professional, educational design with a plain or quiet background and generous space.
  Do not use people, faces, portraits, avatars, or flashy backgrounds unless the user explicitly asks for them.
  Brand references are not permission for visual noise, dramatic lighting, glow, or clickbait effects.
- Make a short title the largest and strongest element. Aim for four to eight words when the brief permits.
  Use clean sans-serif type, high contrast, and minimal styling. Do not use outlines, glow, or decorative effects.
  Keep user-locked wording; if it cannot fit, ask before shortening it. Otherwise write a concise, truthful hook.
- Add one or two supporting elements only when they explain the payoff: a real product screenshot, a relevant
  object, a simple diagram, or restrained generated artwork. A text-led cover is valid when no visual helps.
- Use the harness's image-generation tool when available and useful. Save generated assets under
  `thumbnails/<candidate>/assets/` and keep the generation prompt in that directory. Do not require the user
  to generate an image. If no tool is available, compose from real assets or simple HTML/SVG and state that.
- Prefer generating the supporting artwork without text, then typeset the title in the static HTML. This keeps
  spelling, line breaks, font size, and contrast under direct control. Read the final image, not just its prompt.
- Generated art can illustrate a concept, but it is not proof of a working product or real correspondence.
  Use an email, message, or product screenshot only when the actual asset is supplied or captured with permission.
  Never fabricate a message or private information to fill a placeholder.

Adapt the user's reference prompt to these rules. Keep its calm tone, simple balance, readable type, and
high resolution. Drop the person, skin-tone, camera, indoor-setting, and depth-of-field instructions unless
explicitly requested. Match the film's aspect ratio; do not force every film into a YouTube-shaped 16:9 frame.

Supporting-art prompt template, resolved from the completed film:

```text
Create restrained supporting artwork for a professional, educational video thumbnail about {verified payoff}.
Use {relevant visual elements} only. Keep the background plain or quiet in {reference palette}.
Apply one relevant cue from {brand visual language}; omit it if it does not explain the payoff.
Reserve generous clean space on the left for a large title added separately: {headline}.
Keep the layout simple, calm, balanced, and readable at small size. The visual supports the title, not the reverse.
No people, faces, avatars, flashy backgrounds, dramatic lighting, glow, clickbait, or generated text.
Do not invent product screens, messages, correspondence, or results. Use only the supplied evidence assets.
Aspect ratio: {film aspect ratio}. High-resolution output.
```

Omit irrelevant visual elements instead of filling every slot. Render the finished title and artwork together
through the normal thumbnail command, then inspect at full size and 320 pixels wide.

## Commands and source

After `render` finishes the MP4s, continue without another user prompt:

```bash
$PY "$SKILL/scripts/video_project.py" thumbnail "$PROJECT" --batch "$BATCH" --candidate a \
  --at 12.5 28 --reason "The finished comparison makes the result clear before playback"
```

Repeat for each candidate in this batch. The evidence times must fall within its rendered duration. They
explain the choice; they do not instruct the tool to pick an automatic frame. If a film frame is useful,
extract it into the thumbnail's source directory with FFmpeg, then compose around it:

```bash
ffmpeg -v error -ss 12.5 -i "$PROJECT/out/previews/$BATCH/a.mp4" -frames:v 1 \
  "$PROJECT/thumbnails/a/proof.png"
```

Minimal static composition shape, not a finished design:

```html
<!doctype html>
<html lang="en">
<head><meta charset="UTF-8"><title>Thumbnail</title>
<link rel="stylesheet" href="styles/brand.css">
<style>
html, body { margin: 0; }
#cover { width: 100%; height: 100%; background: var(--ground); color: var(--ink);
  display: grid; place-items: center; }
h1 { font-family: var(--display); font-weight: var(--display-weight); font-size: 96px; }
</style></head>
<body>
<div id="cover" data-composition-id="cover" data-width="1920" data-height="1080"
     data-duration="1" data-no-timeline><h1>The actual payoff</h1></div>
</body>
</html>
```

Read the core engine contract before authoring. Reference an original frozen asset with a relative HTML
`src` or `href`, or keep a copy inside this thumbnail's directory. Keep CSS URL references in local CSS files.
The tool stages the original sealed film assets plus this candidate's frozen thumbnail sources. It never
uses live film edits or another candidate's thumbnail assets to render a cover.

## Review, provenance, and delivery

`render` preserves completed MP4s and reports pending thumbnails. It does not present an incomplete review.
The thumbnail command also packages `<candidate>.share.mp4` with the JPG as its first encoded frame.
The original render stays unchanged. The last required thumbnail creates `out/reviews/<batch-id>.html`,
with the packaged videos, JPG posters, and thumbnail downloads.
Selection and ranking require all candidate thumbnails. The decision pins the presented images and sources.
For an older selection that predates thumbnails, complete this pass, show both outputs, and record the actual
selection again before final encode. Final delivery rejects a thumbnail not pinned by that selection.

`history/batches/<batch-id>/thumbnails.json` records each JPG path/hash, the rendered MP4 hash, evidence times,
reason, AI authorship, a content-addressed thumbnail source manifest, and the packaged playback path/hash.
Sources live in `history/objects/`, like film sources. A thumbnail and first-frame packaging are post-render
artifacts: they do not change the sealed film manifest or replace an already presented output.

Rerunning a completed thumbnail command verifies and reuses its recorded output; it does not apply changes
from the working source or replace an existing image. New thumbnail designs require a new batch. A render
or thumbnail failure does not justify re-encoding a completed film. Inspect any unrecorded output before
moving it aside and retrying. Restore missing or altered recorded outputs and source objects.

After final encode, `final` renders the selected thumbnail again from its frozen sources at delivery size,
then packages the delivery MP4 with that JPG as frame zero. It retains the original as `<delivery-id>.render.mp4`.
Deliver `<delivery-id>.mp4`, `<delivery-id>.jpg`, and the JSON receipt, not the intermediate render. The receipt
links the original render, packaged video, and thumbnail. Changes to working sources cannot leak into that final.
After a film revision, watch the new render and repeat the thumbnail pass; do not reuse a stale receipt.

## Slack and other hosts

The review page uses the JPG as its HTML `poster`. Deliver the JPG for hosts with custom-thumbnail controls.
A neighbouring JPG or embedded MP4 artwork does not force Slack to use it. Slack generates its own preview;
verify with an actual authorised upload before claiming success. Never upload automatically.

Packaged candidate and final MP4s replace exactly the first encoded frame with the thumbnail. They do not
prepend a hold, add frames, change duration, or move audio. Packaging verifies frame count, video timing,
compressed audio packets and their timestamps, and the first-frame image before accepting the output.
The three-second title/index sequence and thin, number-free bottom time-left bar must already exist in the
authored composition; first-frame packaging does not add them. Extending that opening beyond its budget is
a film revision and needs approval. Existing presented files remain unchanged; use a new batch for a new
candidate package. Slack can still choose a later frame, so the opening does not guarantee its preview choice.
