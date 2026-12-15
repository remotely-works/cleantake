# Replicate a reference

The reference is the brief. Rebuild the requested film or interval as closely as possible in editable source. Don't improve the pacing, reinterpret the story, substitute a different demo or add titles. Keep the render, comparisons and working media local.

## Lock the target

Use one exact file. Record its hash, selected range, dimensions, frame count, presentation timestamps and audio start. Use zero-based frames and exclusive ends. Match the source time base or preserve its presentation times. Don't round 24000/1001 to 24 or treat variable-rate video as constant-rate. For an excerpt, trim both sides to the same boundaries and origin.

## Discover assets from the film

Assume the reference film is all you have. Use originals already provided. For everything else, start discovery on the first survey without asking for source files, a repo, search terms or approval of each choice. Use public search when allowed and check any available repo in parallel. Identify distinctive text, fonts, product versions, UI, logos, characters and sound cues from the film itself.

Use [video-assets](../video-assets/SKILL.md) for missing or flattened art. Take clear crops of recurring subjects at their largest size and in revealing poses. Search, inspect candidates and prepare editable layers yourself. Reuse the same artwork in every shot, including small UI appearances. If no suitable source turns up, reconstruct what you can from measurements, then report any genuine blocker.

Compare the silhouette, negative space, face, palette and accessories against the crops before building around a substitute. For a recognizable copyrighted character in animation, work from a user upload; a clear pose in their uploaded film counts. If that is missing, locate the best source link and ask once for the specific upload. Continue independent work. Label any stand-in as a draft, not a finished match. Do not replay the film or trace a sequence of frames.

## Rebuild the hardest shot first

1. Run the [survey](SKILL.md#quick-survey). Map the full interval, including holds. Treat detected cuts as leads. Step through transitions at source cadence. Mark exact frames for the start, extremes, contact, settle and exit of each action. Track sound cues against those same events.
2. Start with the short passage most likely to expose a limitation. At native size, match a still first: copy, line breaks, font metrics, edges, colors, layer order, shadows and crop. Separate camera motion from object motion by tracking a fixed landmark.
3. Match the path and timing between poses. Check intermediate frames for acceleration, overshoot, blur, occlusion and cursor contact. Compare a moving crop as well as the whole frame. Once it holds up, reuse those assets and motion curves across the remaining shots.
4. For audible material use [sound-design](../sound-design/SKILL.md). Rebuild music and effects as editable, independently generated stems on one clock. Match cue offsets, words, pauses, pulse, tone, stereo placement and tails. Audition solo and in sync when possible. Analysis masks are not studio stems. Preserve silence.

Lead with the independently mixed cut. Only reuse reference audio when requested and label that cut explicitly. Deliver the sound source and aligned stems alongside the visual source. Verify the stems sum to the master within the expected rounding error. Check that the **finished video** uses that master, not the reference. For example, with the same FFmpeg build, AAC settings and untrimmed timing, compare these packet payload hashes:

```sh
ffmpeg -v error -i "$master" -map 0:a:0 -c:a aac -b:a 256k -f hash -hash sha256 -
ffmpeg -v error -i "$draft" -map 0:a:0 -c:a copy -f hash -hash sha256 -
```

If the export trims, pads or filters audio, reproduce that chain first. Check start time and sync separately. Neither an exact encode nor similar RMS proves the new mix sounds like the reference.

## Compare the exports

From the skill directory, with absolute paths:

```sh
python3 match.py "$film" "$draft"
```

This checks picture size, frame count, each presentation timestamp and duration before comparing all frames. It prints up to five large differences at least half a second apart. RGB root mean square error is in 8-bit channel values, not a quality score. Compression, color conversion and grain can raise it; a wrong word in a small area can barely move it. Inspect the text and critical actions even when the numbers are low.

At a reported frame, compare the same decoded index in both files. This example writes a full-resolution pair and a difference image to new files. Black in the difference means equal RGB values.

```sh
n=60
ffmpeg -v error -n -i "$film" -i "$draft" -filter_complex "[0:v]select=eq(n\\,$n),format=gbrp,split[a][c];[1:v]select=eq(n\\,$n),format=gbrp,split[b][d];[a][b]hstack[pair];[c][d]blend=all_mode=difference[diff]" -map '[pair]' -frames:v 1 "$work/pair-$n.png" -map '[diff]' -frames:v 1 "$work/diff-$n.png"
```

Inspect recurring subjects at entrance, contact, widest movement and exit. A small character can be completely wrong with little effect on the whole-frame error. Fix the earliest cause of a mismatch, not every frame it affects. Re-render that interval, compare it again, then check the full export at normal speed. Preserve the best cut. Deliver the playable file, editable source, rebuild command and remaining differences with timestamps. Distinguish what was measured from what was seen or heard. Don't claim a 1:1 match from sampled frames or a low error alone.
