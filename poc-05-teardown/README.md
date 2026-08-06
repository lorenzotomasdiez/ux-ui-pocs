# Study 05 - Teardown

Run it at <http://localhost:8765/poc-05-teardown/> with a server started from the repo root.

> **This study ships without its footage, so it will not run on a fresh clone.**
>
> It was built against a real **Notion** advertisement.
> Notion is a real and unrelated company; the mark, the interface, the typeface, the blue and the off-white are all theirs, and the film ends on a genuine call to action for a genuine product.
> Nothing here is affiliated with or endorsed by them.
> `poc-05-teardown/frames/` is therefore gitignored.
>
> Unlike study 04, the copy on this page is not describing a product.
> It is commentary on a specific film, quoting that film's own lines, so a different clip needs the prose rewritten rather than adjusted.

Building the frames is one command:

```sh
./tools/extract-frames.sh -i build/your-ad.mp4 -o poc-05-teardown/frames \
  -p flat -c webp -n 220 -W 1120 -H 700 -q 74
```

`src/flight.js` carries the only hand-authored data: the seven segment boundaries, measured with ffmpeg scene detection, and one representative frame per segment.
Everything else the runtime needs, including the per-frame background colours, is written into the manifest by the extractor.

## Why this study exists

Studies 01 to 04 were handed raw footage.
Whatever a generated clip or a placeholder fractal means, the page decides.

This one was handed a finished advertisement: written, art directed, typeset, cut, colour picked, and ending on its own call to action.
There is nothing left for a landing page to add, and every technique the earlier studies rely on turns into an interruption.

That single change rewrites the layout, the renderer, the codec and the grade.

## What changed

**The copy never touches the picture.**
Studies 01 to 04 all composite type onto the image, and each of them needed a device to survive it: a soft shadow pool, a hard paper panel, a frosted plate, a dimmed surround.
This page has no device because it has no overlap.
The frame is drawn `contain` rather than `cover`, so nothing is cropped, and the margin the letterbox leaves is where the study lives.
It is the only proof in the set with no legibility mechanism at all.

**The study speaks where the film does not.**
Four of the seven segments carry the film's own headline in the film's own typeface.
While one of those is on screen the margin shows the apparatus and a quotation of the line, set small in mono, and nothing else.
The study's prose appears in the joins between segments and in the one long stretch where the product is on screen with nothing written over it.

That is the exact inverse of study 04, where the copy is on screen at all times except during a cut.

**The page's background is read out of the film, frame by frame.**
The extractor samples every frame's own background at its top and bottom edges and writes both lists into the manifest.
The page paints itself those colours, smoothed, and the renderer pulls each frame's plate onto them.

The result is that the picture has no boundary anywhere: no letterbox, no card, no border, no video-shaped rectangle.
When the film drops to near-black for its closing line, the page goes with it, because that is simply what the film is doing at frame 174.

This started as a hand-authored colour ramp and was wrong twice: the film uses two different backgrounds across the clip, and a gradient within one passage of it.
Neither is visible from watching it.
Both come out of measuring it.

**The grade profile applies nothing.**
`tools/extract-frames.sh` gained a fifth profile, `flat`, and it is empty.
The other four assume the input is footage, which is to say material a colourist is expected to interpret; `product` had already pulled back to doing only what would be done to a hero shot.
This input is not footage.
Contrast moves the film's off-white, saturation moves its blue, and unsharp puts halos on burned-in type.

**The codec changed, and it was measured.**
Two of the seven segments are a screen recording of an application window full of 11px body copy, and JPEG's failure mode on hard-edged text is ringing along the glyph edges.

| Encoding | Bytes | SSIM |
| --- | --- | --- |
| JPEG q8 | 62,169 | 0.9929 |
| JPEG q11 | 53,523 | 0.9905 |
| JPEG q13 | 49,144 | 0.9888 |
| **WebP q70** | **39,332** | **0.9954** |
| WebP q78 | 44,160 | 0.9963 |
| WebP q85 | 52,274 | 0.9973 |

One 1120x700 frame of the recording against a lossless reference.
Better quality for 37% fewer bytes than the most expensive JPEG tested, and the SSIM understates it because the metric spreads the error over a frame that is four fifths flat plate while the damage is concentrated in the text.

**The frames belong to the document, not to the flight.**
In studies 01 to 04 the sequence is loaded for the scrubber and then sits idle for the rest of the page.
Here the same decoded bitmaps draw the seven-up segment map and the registered figure at the end, at the cost of one `drawImage` each.

**There is a real control registered onto a drawn one.**
The film ends on a rendered button and a rendered cursor moving onto it.
That button cannot be clicked, focused or instrumented, so the page puts a real one on top of it, positioned against the frame's contained rect rather than the canvas box so it survives every resize.
The rectangle was recovered by scanning the decoded frame for the film's blue, not estimated.

## Comparison across the set

| | 01 dither | 02 halftone | 03 warp | 04 launch | 05 teardown |
| --- | --- | --- | --- | --- | --- |
| Footage is | Raw | Raw | Raw | Raw | **Finished** |
| Image is | Decoration | Decoration | Decoration | Evidence | Somebody's work |
| Treatment | Destructive | Destructive | Destructive | Non-destructive | **None** |
| Architecture | Page is the flight | Page is the flight | Flight is the backdrop | Flight is a section | **Flight is a shared asset** |
| Fit | Cover | Cover | Cover | Cover | **Contain** |
| Copy sits | On the image | On the image | On the image | On the image | **Beside it** |
| Legibility device | Shadow pool | Paper panel | Frosted plate | The treatment | **None needed** |
| Typeface class | Serif | Grotesk | Mono | System UI | Display serif + mono |
| Codec | JPEG | JPEG | JPEG | JPEG | **WebP** |
| Frames | 180 | 180 | 180 | 180 | 220 |
| Payload | 11 MB | 7.3 MB | 6.1 MB | 5.7 MB | 6.0 MB |

## Files

| Path | Role |
| --- | --- |
| `src/plate.js` | Contain fit, edge extension, per-frame plate substitution |
| `src/flight.js` | Linear scrub, ground read from the film, segments, the yielding rule |
| `src/stills.js` | The sequence used as a document asset, and the registered control |
| `src/frames.js` | Progressive loader, unchanged from studies 01 to 04 |
| `src/site.css` | An editorial page that happens to contain a scrubber |
| `docs/NOTES.md` | Reasoning, measurements and the bugs found |

## About the footage

The film belongs to Notion and shows Notion's product.
It is used here as the subject of a technical study, unaltered: no grade, no crop, no retouching, and its own copy quoted rather than replaced.
The `flat` profile applying nothing is not a stylistic choice, it is that commitment expressed in the pipeline.

Study 04 invented a brand and then found itself describing somebody else's product in that invented brand's voice, which its notes flagged as awkward.
This study does not repeat it.
There is no fictional company here, no invented pricing and no fabricated testimonial.
The page is what it says it is, which is the only framing under which using the real material is legitimate.

The frames are not in the repository.
