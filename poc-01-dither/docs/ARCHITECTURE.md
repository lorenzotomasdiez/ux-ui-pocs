# Architecture

How the code works, and why it is shaped this way.

## The whole trick, in three lines

Everything else in the repo exists to serve this:

```
progress = (scrollY - stageTop) / (stageHeight - viewportHeight)
frame    = pacing(progress) * (frameCount - 1)
render(frames[round(frame)])
```

A canvas is pinned with `position: sticky` inside a spacer that is deliberately taller than the viewport.
As the page scrolls, the spacer moves past the pinned canvas.
Dividing how far it has moved by how far it can move gives a number between zero and one.
That number picks a frame.

If that reads as underwhelming, it should.
The technique is not clever.
What makes it feel expensive is the pacing, the smoothing, and the surface treatment, all of which are layered on top of those three lines.

## Data flow

```
build/source.mp4
      |
      |  tools/extract-frames.sh   (grade, scale, resample, encode)
      v
frames/desktop/0001.jpg ... 0180.jpg      960 x 540
frames/mobile/0001.jpg  ... 0180.jpg      480 x 270
frames/manifest.json
      |
      |  src/scrub.js  reads manifest, picks a tier
      v
src/frames.js      progressive loader -> ImageBitmap[]
      |
      |  scroll event -> target progress
      |  rAF loop     -> smoothed progress -> frame index
      v
src/dither.js      uploads the frame as a texture, renders the quad
      v
<canvas>           with DOM beats and HUD layered above
```

## Files

### `tools/make-placeholder.sh`

Synthesises the stand-in footage.

```
mandelbrot=size=1440x810:rate=30:maxiter=1400
          :start_scale=0.045:end_scale=0.00012:end_pts=180
          :inner=period:outer=iteration_count
```

Those are the script's defaults; every one is overridable by flag, which is how
proof 02 targets a different region of the set.

The scale range matters.
Starting at 2.8 shows the recognisable whole Mandelbrot set, which reads as a blob rather than a landscape.
Starting at 0.045 puts the entire flight inside the detailed boundary region, where the imagery reads as an engraved coastline.

This script is the only part of the repo that would be deleted when real footage arrives.

### `tools/extract-frames.sh`

Turns any video into a two-tier frame sequence plus a manifest.
It does not care where the video came from.

It is shared with proof 02 and selects a grade with `-p`. Proof 01 uses `gray`:

```
format=gray,eq=contrast=1.28:brightness=-0.04:gamma=0.95,unsharp=5:5:0.7
```

The grade runs before scaling.

`format=gray` discards colour entirely.
The contrast push and sharpen happen while there are still 8 bits per pixel to work with, because ordered dithering collapses into mush when the midtones are flat.

The `fps` filter resamples to exactly the target frame count over the clip's duration, so the frame count is independent of the source frame rate.

Output is two tiers and `frames/manifest.json`, which records frame count, filename pattern, index padding and tier dimensions.

### `src/frames.js` - progressive loader

Loading all 180 frames before showing anything is the obvious implementation and the wrong one.
It puts a multi-second blank screen in front of every visitor.

Instead frames load in stride passes: every 12th, then every 6th, then every 3rd, then the rest.
After the first pass the entire scroll range is already covered coarsely, so the page can go interactive while the gaps fill in behind it.

`get(index)` returns the nearest loaded frame, searching outward.
An early scroll therefore shows a chunkier flight rather than a hole.

`load()` resolves once `readyAt` frames are in, currently 30, then keeps loading in the background.
Concurrency is capped at 8.

Frames are decoded with `createImageBitmap` where available, which decodes off the main thread and hands the GPU a texture source it can upload without a second decode.
There is an `<img>` fallback for `file://`, where `fetch` is blocked.

A frame that fails to load is swallowed rather than fatal, because it degrades to its neighbour.

### `src/dither.js` - WebGL renderer

Draws one frame to a full-screen triangle and quantises it to two tones through an 8x8 Bayer matrix.

The dither is applied at render time rather than baked into the frames.
That means the frames stay ordinary grayscale JPEGs, and cell size, contrast and tint remain live parameters.

Key details in the fragment shader:

**Cell snapping.**
`gl_FragCoord` is floored to a cell grid before sampling, so one texel decision drives the whole cell.
Sampling per pixel would alias the dither into noise.

**The Bayer function.**
`bayer2` is the 2x2 base case; each wrapper folds in another octave to reach 4x4 and 8x8.
This exists because GLSL ES 1.0 cannot index a const array with a varying expression.

**The cursor lens.**
Cell size shrinks toward the pointer, so the image gains detail locally without any change to the underlying frame.
This is the clearest demonstration that the dither is live rather than baked.

**Cover fit.**
`uCover` emulates `object-fit: cover`, computed on the CPU from canvas aspect versus source aspect and applied as a UV scale around centre.

**Tonal ceiling.**
`uPaper` is `#a49c8f`, well below the type colour of `#efe9dd`.
This is the single most important value in the file; see the contrast note below.

A 2D canvas fallback handles the no-WebGL case with correct framing and tone but no quantisation.

### `src/scrub.js` - scroll mapping and render loop

**Pacing table.**
`PACING` is a list of anchors mapping scroll progress to footage progress, smoothstepped between them.
Where the two columns advance at different rates the footage appears to slow or accelerate.
Three anchors are holds, positioned so each beat of copy has room to be read while the flight drifts rather than stalling outright.

**Smoothing.**
The scroll handler only sets a target.
A `requestAnimationFrame` loop lerps toward it at `SMOOTHING = 0.14` per frame and snaps when within `EPSILON`.
This inertial settle is most of what makes the scrub feel expensive rather than mechanical.

The underlying progress is a float; the displayed frame is rounded.
The result is deliberate stepping with momentum behind it, matching the roughly-11fps look described in the source material.

**Device tiering.**
`pickTier()` returns `mobile` on `saveData`, slow effective connection types, a short edge of 540px or less, or a coarse pointer.

**Dirty flag.**
The rAF loop runs continuously but skips all work unless the flight is unsettled or something marked it dirty.
Pointer movement marks it dirty so the lens follows.

**Late frames.**
When background loading completes, `shownFrame` is reset to force a redraw, so a stand-in neighbour is replaced by the real frame.

### `src/site.css`

Layout, type and the legibility system.

**The pinned region.**

```css
.flight { height: calc(var(--frame-count) * var(--px-per-frame) * 1px + 100vh); }
.flight__viewport { position: sticky; top: 0; height: 100svh; }
```

At 180 frames and 18px per frame that is 3240px of travel plus one viewport, roughly 3.2 screens of scrolling.

**Layer order inside the viewport.**
Canvas at the base, `.scrim` at z-index auto, `.beats` at 2, `.hud` at 3.
The scrim sits below the text on purpose; it darkens the image, not the copy.

**Per-beat shadow pools.**
Each beat carries a `::before` radial gradient rather than relying on one flat scrim over the whole frame.
The image stays fully visible everywhere the type is not.

The radius is `49%` for a reason documented in `docs/BUILD-LOG.md`: radial-gradient radius percentages resolve against the full box, not half of it, so anything above 50% overflows and gets clipped into a visible rectangle.

**Reduced motion.**
Gets a different page, not a compressed one.
The flight becomes a still banner, the beats become ordinary stacked sections in normal flow, and the HUD and shadow pools are removed.

## The contrast rule

This is the one design decision worth carrying to any other project using this technique.

The image renders at `#a49c8f`.
Headlines are `#efe9dd`.

The first build rendered the image at the same `#efe9dd` as the type, and the headline was unreadable over bright frames.
The instinct is to stack scrims on top, which only muddies the image without fixing the ratio.

If the brightest dither cell matches the headline colour, no amount of scrim rescues the contrast.
The type has to sit above the image's entire tonal range, not fight the top of it.

Cap the image, then add a light shadow pool for the busy midtones.
In that order.
