# Scroll-scrubbed frame sequence

A working implementation of the scroll-driven "dithered film" landing page technique.
No dependencies, no framework, no AI generation.

The footage is synthesised locally with ffmpeg.
Swapping it for real generated video changes nothing but the contents of `build/source.mp4`.

## Run it

```sh
python3 -m http.server 8765          # from the repo root, not this directory
open http://localhost:8765/poc-01-dither/
```

A server is required.
The runtime fetches `frames/manifest.json`, which `file://` blocks.
There is a fallback for that case, but the frames themselves still need HTTP.

## Regenerate the assets

Run from the repo root; `tools/` is shared across proofs.

```sh
./tools/make-placeholder.sh -o build/source.mp4 -t 6
./tools/extract-frames.sh -i build/source.mp4 -o poc-01-dither/frames -n 180 -p gray
```

`extract-frames.sh` does not care where the video came from.
Point it at a Seedance clip, a stock download, or a phone recording and the rest of the build is unchanged.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code works and why it is shaped this way |
| [docs/BUILD-LOG.md](docs/BUILD-LOG.md) | Measurements, dead ends, bugs found, what is unverified |
| [docs/RESEARCH.md](docs/RESEARCH.md) | Sources consulted, and which parts are original |

## The short version

The whole illusion is three lines of arithmetic in `src/scrub.js`:

```
progress = (scrollY - stageTop) / (stageHeight - viewportHeight)
frame    = pacing(progress) * (frameCount - 1)
render(frames[round(frame)])
```

A `position: sticky` canvas is pinned inside a tall spacer.
Scroll offset over that spacer gives a number between zero and one, and that number picks a frame.

The frames are individual JPEGs rather than a `<video>` element because browsers cannot seek video reliably enough to scrub it, iOS Safari worst of all.
This is the same approach Apple has used on product pages for years.
The AI tooling in the original write-ups produces only the source clip; it has nothing to do with the runtime.

## Files

| Path | Role |
| --- | --- |
| `tools/make-placeholder.sh` | Synthesises placeholder footage with ffmpeg |
| `tools/extract-frames.sh` | Any video to a two-tier frame sequence plus manifest |
| `src/frames.js` | Progressive loader |
| `src/dither.js` | WebGL ordered-dither renderer |
| `src/scrub.js` | Scroll mapping, pacing, render loop |
| `src/site.css` | Layout, type, legibility system |
| `index.html` | Markup and content |

## Four decisions worth carrying elsewhere

**Payload is the constraint, not the code.**
A naive extraction came to 29 MB.
Because the shader quantises to two tones at roughly 2px cells, source resolution above 960x540 is invisible in the output.
The desktop tier is 960x540 at ~11 MB and the mobile tier is 480x270 at ~2.2 MB, and phones never request the desktop tier.

**Loading is progressive, not all-or-nothing.**
Frames load in stride passes: every 12th, then every 6th, then every 3rd, then the rest.
After the first pass the whole scroll range is coarsely covered, so the page goes interactive at 30 of 180 frames.
`FrameSequence.get()` returns the nearest loaded frame, so an early scroll shows a chunkier flight rather than a gap.

**The image must top out below the type colour.**
Frames render at `#a49c8f`; headlines are `#efe9dd`.
If the brightest dither cell matches the headline, no amount of scrim rescues the contrast.
The type has to sit above the image's whole tonal range rather than fight the top of it.

**Reduced motion gets a different page, not a smaller one.**
The scroll-scrub is the entire point of the pinned layout, so with it disabled the flight becomes a still banner and the beats become ordinary stacked sections.

## Status

Verified in Chromium: frame range hits exactly `001 / 180` at both ends, mobile tier selection correct, reduced motion renders unclipped, no console errors.

Not tested in Safari or Firefox.
The `<img>` and 2D-canvas fallback paths have never been exercised.
See the end of [docs/BUILD-LOG.md](docs/BUILD-LOG.md) for the full list of gaps.
