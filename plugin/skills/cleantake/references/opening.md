# Opening and progress bar

Author the opening and the progress bar in the composition, so preview, seeking, checks, and rendered frames use the same timing.
Do not simulate it by covering an encoded MP4 with an image for several seconds. The starter in
`../assets/starter/` wires both; replace its placeholder copy with the real concept.

## First three seconds: title and index

- Reserve exactly `0–3s` for the title and a quick index: two or three short labels for what the film covers.
  The title is complete and readable from frame zero. Let the index settle quickly and remain readable.
- Keep the index brief enough to read within three seconds. Prefer a few words per item, not sentences or
  a full table of contents. It must describe the actual film, not promise missing topics.
- Choose the title once, in the brief: the opening shows it and the thumbnail later reuses the same words, so
  no second batch is needed just to match them. Reuse the thumbnail's visual assets where they fit, and its brand
  only when the film uses the same pack; a
  thumbnail-only brand never rethemes the film (`thumbnail-brands.md`). This is a composed opening, not a logo
  bumper or a one-frame thumbnail flash followed by an unrelated layout.
- Budget these three seconds inside the requested film length. Retain real narration alignment and reading
  time; do not hide the old opening under a cover or add three seconds without updating the authored timeline.
- Keep captions within their scene. Narration during the opening must introduce its title or agenda; body
  narration belongs with the body content. Music still requires the user's approval.

The cover is still designed after reviewing the finished story. Use the first body draft to find its payoff,
then finalise the thumbnail and the matching opening together. If this changes the working composition,
seal a new batch and render the revised composition before presentation. Keep old batches unchanged.
A technical finishing pass is not permission to invent additional creative variants.

## Progress bar

The starter wires the bar: `.video-progress` holds `.progress-fill` (`transform-origin: left center`), and
each scene's motion module sets `scaleX(frame / (totalFrames - 1))` from `0` to `1` over the full film length
using Nanoframes' global `frame`. Keep it that way.

- Visual only: no percentage, numbers, clock, labels, or footer band. Its `aria-label` is not visible copy.
- `6px` tall on a 1080p canvas, pinned to the composition's absolute bottom edge (`left: 0; right: 0; bottom: 0`)
  with no margins. Scale the thickness for another canvas; do not move captions up for it.
- It fills **left to right** (`0` → `1`), continuously, over the full film duration including opening and
  closing. Never shrink it right-to-left (`1` → `0`), never step it by scene or second, and never drive it
  from a wall clock, CSS animation, or animated `width`.
- It stays above scene backgrounds from first frame to last, and frame zero shows the empty track.
- Colour: Remotely uses its purple `--accent` through `--progress-color`; other packs use neutral `--ink`. Never
  use Hindsight's agent violet as a generic progress colour. The user can choose another clearly visible colour.

## Verify before presentation

1. Inspect frame zero and a frame near `2.9s`: the title/index opening is readable, with no blank start.
2. Inspect the cut at `3s`: the body starts on its authored boundary and the index does not linger.
3. Seek to the start, midpoint, and final frame: the bar is empty, half, and nearly full, with no visible numbers.
   Seek backward and forward: it follows elapsed time without resetting at scene boundaries, and reaches the
   exact bottom and both side edges.
4. Verify the duration is in the accepted range (`video-types.md` § Length), and verify narration alignment, copy, reading time, and bar contrast after any revision.

First-frame packaging is a compatibility fallback for hosts that sample frame zero. It does not author the
three-second opening or the bar; both must already exist in the checked composition.
