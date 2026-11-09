# Render performance

The engine captures a film by seeking its timeline frame by frame, so a heavy frame never drops. It slows
the render, stutters Studio preview, and can make a frame come out wrong. Here, performance means two things:
every frame renders the same way every time, and a render finishes in reasonable time.

Correctness comes first. A fast render of a frame that differs between preview and output is a failure.

## Determinism

These make preview, check, and render disagree. Fix them before any speed work.

| Cause | Fix |
|---|---|
| CSS transitions, `Date.now()`, `requestAnimationFrame`, timers | Drive motion from the registered timeline or the `hf-seek` time |
| Unseeded randomness | Seed it, or bake the values into the source |
| Layout measured in `onUpdate` | Measure once before the timeline is built |
| Two timelines writing one property | One owner per property |
| Timeline registered before an async build finished | Register after the build; heavy setup uses `window.__hf.buildReady` |
| Remote fonts, images, or scripts | Ship them locally in the project |
| A detached render inheriting a tool call's temp dir | Set a stable `TMPDIR`, `TMP`, and `TEMP` (`anti-patterns.md`) |

## What costs render time

Read the second line of the render summary first. It reports the capture path, GPU mode, and per-stage times
(`compile`, `setup`, `capture`, `encode`). `capture` is the frame loop; that is where composition cost shows.
A `screenshot` capture path with `software gpu` is the slow path.

Work down this list. It is ordered by how often each item is the cause.

1. **Frame count.** 60 fps doubles capture against 30. Iterate at the draft defaults (`--quality draft`,
   `--fps 30`); only `final` needs delivery settings. 4K supersampling also multiplies capture cost.
2. **Paint-heavy effects.** Animated `blur()` and `backdrop-filter`, large `box-shadow`, and big filtered
   layers repaint every frame. Keep animated blur small (a few pixels softens a swap) and animate shadows
   with `filter: drop-shadow()` or not at all.
3. **Layout every frame.** Animated `width`, `height`, `top`, `left`, `margin`, or `padding` force layout per
   frame and move neighbours. Use `transform` and `opacity`.
4. **Inherited custom properties.** Writing a CSS variable on a parent each frame recalculates styles for
   every descendant. Write the transform on the element that moves.
5. **Too many moving nodes.** Splitting long paragraphs into per-letter spans multiplies work. Split only the
   words that animate.
6. **Heavy media.** Oversized images decode at full size: export them at about twice their displayed size for
   4K, not at camera resolution. Video clips decode per frame; trim them to the used range.
7. **3D, shaders, canvas.** Register expensive setup through `buildReady` so it does not count against every
   frame, and draw from the seek time.

`will-change` does not fix determinism or capture time. Leave it out unless a measured problem calls for it.

## Diagnose

1. List each heavy element with its driver, animated properties, and scene.
2. Render once and read the stage timings. Compare `capture` against a scene with the suspect removed.
3. Name the cause from the tables above before changing anything. "Seems faster" is not a diagnosis.
4. Studio preview stutter alone is not a render fault. Check the rendered frames before changing motion.

Report each finding as:

```
[Element] compositions/s3.html
Cause: animated backdrop-filter on a full-frame layer
Before: backdrop-filter blur(24px) tweened over 1.2 s
After: static blurred still under an opacity crossfade
Verified: render timing / frames only
```

Fix in order: determinism first, then capture cost.
