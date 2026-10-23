# Opening and progress

These are separate features. Author both in the composition, so Studio, seeking, checks, and rendered frames
use the same timing. Do not simulate them by covering an encoded MP4 with an image for several seconds.
The starter in `../assets/template.html` wires both features; replace its placeholder copy with the real concept.

## First three seconds: title and index

- Reserve exactly `0–3s` for the title and a quick index: two or three short labels for what the film covers.
  The title is complete and readable from frame zero. Let the index settle quickly and remain readable.
- Keep the index brief enough to read within three seconds. Prefer a few words per item, not sentences or
  a full table of contents. It must describe the actual film, not promise missing topics.
- Reuse the thumbnail's title, visual assets, and brand direction. This is a composed opening, not a logo
  bumper or a one-frame thumbnail flash followed by an unrelated layout.
- Budget these three seconds inside the requested film length. Retain real narration alignment and reading
  time; do not hide the old opening under a cover or add three seconds without updating the authored timeline.
- Keep captions within their scene. Narration during the opening must introduce its title or agenda; body
  narration belongs with the body content. Music still requires the user's approval.

The cover is still designed after reviewing the finished story. Use the first body draft to find its payoff,
then finalise the thumbnail and the matching opening together. If this changes the working composition,
seal a new batch and render the revised composition before presentation. Keep old batches unchanged.
A technical finishing pass is not permission to invent additional creative variants.

## Absolute-bottom time-left bar

- Use a visual bar only: no percentage text, numbers, clock, labels, or large footer panel.
- Pin it to the composition's absolute bottom edge: `left: 0; right: 0; bottom: 0`. No bottom or side margin.
  It belongs to the video frame, not the browser viewport or Studio window.
- Keep it subtle: about `3px` high on a 1080p authored canvas, with a quiet track and a low-emphasis fill.
  Do not reserve a footer band or move captions upward for a numeric readout that does not exist.
- Show the remaining portion of the film: full at the start, half at the midpoint, empty at the end.
  Update continuously through the seekable timeline, frame by frame. Do not step it by scene or whole seconds.
- Use the full composition duration, including the opening and closing. Read that duration from the HTML root,
  not `project.json`, a second hard-coded duration, a wall clock, or an independent CSS animation.
- Keep the bar above scene backgrounds and visible through the opening, body, and closing. Use a transform
  such as `scaleX` with left-origin scaling; do not animate layout width.
- Match the reference without making it decorative noise. Remotely uses its purple `--accent` through
  `--progress-color`. Other packs default to neutral `--ink`; do not use Hindsight's agent violet as a generic
  progress colour. The user can explicitly choose another suitable colour.

The starter's contract is:

```html
<div class="remaining-progress" aria-label="Video time remaining">
  <div id="remaining-fill"></div>
</div>
```

```css
.remaining-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  z-index: 10;
  background: var(--line);
  pointer-events: none;
}
#remaining-fill {
  width: 100%;
  height: 100%;
  background: var(--progress-color, var(--ink));
  opacity: 0.65;
  transform-origin: left center;
}
```

Add the bar to the composition's one paused GSAP timeline before registering it:

```javascript
const duration = Number(document.getElementById('root').dataset.duration);
tl.fromTo('#remaining-fill', { scaleX: 1 }, { scaleX: 0, duration, ease: 'none' }, 0);
```

The `aria-label` is not visible copy. Do not add a visible readout beside the bar. Scale the authored bar
thickness for a different canvas rather than adding padding or a tall control strip. Include its full starting
state in the still used for frame-zero packaging, so that first frame does not drop or jump the bar.

## Verify before presentation

1. Inspect frame zero and a frame near `2.9s`: the title/index opening is readable, with no blank start.
2. Inspect the cut at `3s`: the body starts on its authored boundary and the index does not linger.
3. Seek to the start, midpoint, and final frame: the bar is full, half, and nearly empty, with no visible numbers.
4. Check that the bar reaches the exact bottom and both horizontal edges without clipping important content.
5. Check the selected reference's colour and contrast, including Remotely purple and Hindsight's neutral fill.
6. Verify the requested duration, narration alignment, copy, and reading time after any opening revision.

First-frame packaging remains a compatibility fallback for hosts that sample frame zero. It does not author
this three-second sequence or the time-left bar. Both must already exist in the checked composition.
