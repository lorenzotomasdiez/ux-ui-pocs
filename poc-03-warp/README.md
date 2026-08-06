# Proof 03 - Velocity displacement

Run it at <http://localhost:8765/poc-03-warp/> with a server started from the repo root.

## Why this proof exists

Proof 02 changed the surface and kept everything else.
That was the point, and it worked, but it left the set looking like one idea wearing two coats of paint.

This one changes the two things proof 02 deliberately did not: the **input** and the **page architecture**.

**New input.**
Proofs 01 and 02 read scroll position and nothing else.
This one also reads scroll velocity, which the frame sequence cannot encode and which has to be derived at runtime.
Three effects come off it: a lateral ripple, a directional smear along the scroll axis, and a chromatic split with red leading and blue trailing.
All three fall to zero when you stop, so a still page is clean and only a moving one is distressed.

**New architecture.**
Proofs 01 and 02 pin a canvas inside an oversized spacer and absolutely position the copy over it.
Here the canvas is `position: fixed` and this is an ordinary document.
The frame index maps to whole-page scroll progress, so adding a section reflows the flight by itself instead of needing the spacer height and the beat ranges retuned.

The cost is control: there is no pacing table, because there are no beats to hold for.
Section heights set the rhythm.
That trade is the reason this is a separate proof rather than a reskin.

## Comparison across the set

| | 01 dither | 02 halftone | 03 warp |
| --- | --- | --- | --- |
| Inputs | Position | Position | Position **and velocity** |
| Layout | Pinned spacer | Pinned spacer | Fixed backdrop, normal flow |
| Copy | Absolutely positioned beats | Absolutely positioned beats | Ordinary sections |
| Pacing | Table with holds | Table with holds | None, by design |
| Legibility device | Soft shadow pool | Hard paper panel | Frosted blurred plate |
| Typeface class | Serif | Grotesk | Mono |
| Palette | Dark warm grey | Light warm paper | Dark cool blue |
| Samples per fragment | 1 | 4 | 15 (5 taps x RGB) |
| Payload | 11 MB | 7.3 MB | 6.1 MB |

## Files

| Path | Role |
| --- | --- |
| `src/warp.js` | Displacement, smear and chromatic split |
| `src/drift.js` | Whole-page scroll mapping and velocity tracking |
| `src/frames.js` | Progressive loader, identical to proofs 01 and 02 |
| `src/site.css` | Frosted-band layout |
| `docs/NOTES.md` | Reasoning, measurements and the bugs found |

## Two things worth knowing

**Velocity is derived from the eased position, not from scroll events.**
Reading `wheel` deltas gives a spiky signal arriving at the input device's rate, which produces a distortion that stutters independently of what is on screen.
Here it is the difference between the current and previous *smoothed* positions, sampled once per rendered frame: already eased, in the same clock as the render, and decaying on its own so the sheet relaxes rather than snapping flat.

**The wave phase advances with distance, not with a clock.**
Driving it from a timer would leave the page shimmering forever while stationary.
Advancing it with distance travelled means a still page is perfectly still, which is the whole premise.
It is also why nothing here needs `Date.now()`.

## Payload note

This proof carries colour at 960x540 and weighs less than proof 01's grayscale at the same resolution.
Smooth gradients compress; fractal noise does not.
Resolution is a poor proxy for weight, and the only reliable method is to measure the actual footage.
