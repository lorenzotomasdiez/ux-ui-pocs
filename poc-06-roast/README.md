# Study 06 - Raking Light

Run it at <http://localhost:8765/poc-06-roast/> with a server started from the repo root.

> **This study ships without its footage, so it will not run on a fresh clone.**
>
> It was built against a five-second clip generated with **Kling AI**: a matte black coffee bag standing in a dark room while a warm light crosses behind it.
> The bag is a stock packaging mockup and its printed text reads *coffee bag mockup*, because that is what it is.
> `poc-06-roast/frames/` is gitignored.
>
> There is no brand here, no product, no price and no claim.
> The specification on the page describes the page.

Building the frames is one command:

```sh
./tools/extract-frames.sh -i build/your-clip.mp4 -o poc-06-roast/frames \
  -p lift -c webp -x 720:1200:0:0 -n 120 -W 720 -H 1200 -q 82
```

`-x` crops the generator's watermark off the bottom of every frame before anything else runs.
`src/flight.js` carries the only hand-authored data: six beat boundaries and the geometry of the candidate slots.
Where each beat actually goes is computed at load from the manifest.

## Why this study exists

Every study in this set has had to answer the same question, and all five before this one answered it the same way.

Put type over a moving image and it will eventually be illegible, because the image is not the same brightness twice.
Study 01 put a soft shadow pool under the words.
Study 02 put a hard paper panel behind them.
Study 03 used a frosted plate.
Study 04 dimmed the surround.
Study 05 gave up on the overlap entirely and moved the type into the margin.

Five compositional answers to what is actually a measurement problem.
A frame has dark parts.
If you knew where they were you would not need a device, you would just put the words there.

So the extractor now measures the light, and the page reads that measurement and solves for the placement.

## What is new

**The type is placed by a solver, not by a designer.**
Twenty-four candidate slots are declared as geometry.
Six beats are declared as frame ranges and prose.
The pairing is computed at load: each beat goes to the slot with the lowest peak luminance across every frame it is on screen for.
There is no coordinate anywhere in this proof that a person chose by looking at a frame.

**The result is boring, and that is the point.**
The solver puts the first four beats in the top right and the last two on the floor, and it moves them exactly once, at the moment the lamp climbs high enough that the top of the frame stops being dark.
One move, in the right place, for a reason you can watch happen.

**A placement chosen on a still is not a placement.**
Top centre measures 9.8:1 against white type over the first twenty frames of this clip and 1.1:1 over the last sixteen.
Even top right, which wins the opening at 13.0:1, has fallen to 2.5:1 by the end - which is precisely why the type is on the floor by then.
No key frame contains any of that, so the page ships an instrument that lets you scrub any frame and watch all twenty-four slots rescore.

**The probe reports maxima, not averages, and this took two attempts.**
The first version area-averaged, and averages hide exactly the thing that matters.
See `docs/NOTES.md`; it shipped a 9:1 claim on type that measured 1.1:1.

**The renderer does nothing.**
Study 05 ran a fragment shader that emulated `object-fit`, extended edge pixels into the letterbox and substituted every pixel near the frame's plate.
This one calls `drawImage`.
All of the intelligence moved out of the renderer and into the layout, and once the type is standing somewhere dark there is nothing left for a shader to fix.
It is the first proof in the set with no WebGL path, and therefore the first with no WebGL fallback to get wrong.

**The film is given a hard edge on purpose.**
Study 05 spent a whole shader erasing the boundary between its picture and its page, because there the film's background *was* the page's.
Here it is not.
This is a photograph of a lit room, and a page pretending to be that room would have to flash when the room does.
So the stage is an object with a corner radius, and the page is a different room that happens to contain it.

**The page is lit by the film anyway.**
Mean exposure, one byte per frame, drives a four-percent lift off black and a soft bloom behind the stage.
It is meant to be felt and never noticed.

**The one colour is measured.**
The accent is the most saturated of the 240 corner samples the extractor takes, held at a fixed luminance so its hue is the film's and its brightness is the page's.
That is `#c99170`, and it comes out of the lit floor near the end of the clip.

**When the guarantee cannot hold, the page says so and withdraws.**
5×2 cells is the only block geometry this film can certify; at 5×3 the best slot for the last beat is 2.5:1 and at 5×4 nothing anywhere clears 0.9:1.
If the type outgrows that rectangle — a narrow viewport, a larger default font size, a longer translation — the page detects it at runtime and moves every beat below the picture rather than sitting on pixels nobody measured.

## Comparison across the set

| | 01 dither | 02 halftone | 03 warp | 04 launch | 05 teardown | 06 raking light |
| --- | --- | --- | --- | --- | --- | --- |
| Footage is | Raw | Raw | Raw | Raw | Finished | Raw, and portrait |
| The subject is | Decoration | Decoration | Decoration | Evidence | Somebody's work | **A lighting event** |
| Treatment | Destructive | Destructive | Destructive | Non-destructive | None | Protective |
| Fit | Cover | Cover | Cover | Cover | Contain | Contain, hard edge |
| Copy sits | On the image | On the image | On the image | On the image | Beside it | **On the image, by measurement** |
| Legibility device | Shadow pool | Paper panel | Frosted plate | The treatment | None needed | **None; the type moves instead** |
| Renderer | Shader | Shader | Shader | Shader | Shader | **`drawImage`** |
| Codec | JPEG | JPEG | JPEG | JPEG | WebP | WebP |
| Frames | 180 | 180 | 180 | 180 | 220 | 120 |
| Payload | 11 MB | 7.3 MB | 6.1 MB | 5.7 MB | 6.0 MB | **3.4 MB** |
| Engines tested | Chromium | Chromium | Chromium | Chromium | Chromium | **Chromium, WebKit, Firefox** |

## Files

| Path | Role |
| --- | --- |
| `src/probe.js` | Decodes the light probe, solves slot placement, derives the accent |
| `src/flight.js` | Scrub, beats, the solve, the containment guard, the apparatus |
| `src/solve.js` | The instrument: any frame, all twenty-four slots scored |
| `src/draw.js` | The renderer, which is forty lines and does nothing to the image |
| `src/frames.js` | Progressive loader, unchanged from studies 01 to 05 |
| `src/site.css` | Apple's product page, openly |
| `docs/NOTES.md` | Reasoning, measurements, and the two defects that shipped before being caught |

## About the footage

Generated with Kling AI, so it is not ours to redistribute and the frames stay out of the repository.
The only alteration is the crop that removes the generator's own watermark from the bottom of every frame.
The `lift` grade profile exists to protect the shadows rather than to improve the picture, because in this proof the shadows are the input to the layout.
