# Progress

Author the time-left bar in the composition, so Studio, seeking, checks, and rendered frames use the same
timing. The starter in `../assets/template.html` wires the bar into the composition's seekable timeline.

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

1. Seek to the start, midpoint, and final frame: the bar is full, half, and nearly empty, with no visible numbers.
2. Check that the bar reaches the exact bottom and both horizontal edges without clipping important content.
3. Check the selected reference's colour and contrast, including Remotely purple and Hindsight's neutral fill.

First-frame packaging does not create or animate this bar. It must already exist in the checked composition.

See `opening.md` for the separate three-second title/index opening.
