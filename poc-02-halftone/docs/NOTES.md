# Proof 02 build notes

What was tried, what the numbers were, and what broke.

Assumes [proof 01's build log](../../poc-01-dither/docs/BUILD-LOG.md) as background; this only records what is new.

## 1. Getting colour that was not garish

The mandelbrot filter emits a saturated rainbow by default.
The first colour render came out neon green, cyan and pink: clip-art, not print, and it separated badly because every hue was already at maximum saturation.

Two approaches were considered.

**Grade the rainbow toward a limited palette.**
Rejected: the input hues are arbitrary, so any correction is fighting the source rather than directing it.

**Discard the colour and re-map luminance.**
Chosen.
The clip is flattened to grayscale and then pushed through per-channel curves with three control points, producing a navy to brick to cream ramp.

That gives a controlled two-pass-print look and, more importantly, puts real signal on all four screens: navy carries cyan and black, the warm midtones carry magenta and yellow.
A duotone would have looked fine and demonstrated nothing, because two of the four screens would have been nearly empty.

### The mistake in the first grade

The first tritone applied contrast *after* the curves.
Result: the left two-thirds of every frame was a flat ochre field with almost no structure.

Fractal texture clusters into a narrow luminance band.
Mapping that narrow band through the curve lands most of the frame on the same output colour, and one flat colour screens as one flat field of dots.

Fix: spread luminance *before* the curves, with `eq=contrast=1.42` ahead of them rather than a milder contrast after.
The curve then has range to separate.

Cost: 6.3 MB to 7.3 MB, because more tonal variation is more entropy for JPEG to encode.
Worth it.

## 2. Payload

Benchmarked on 20 frames sampled every 9th across the clip, not the first 20.
That was proof 01's mistake and it is not repeated here.

| Resolution | Quality | Per frame | Projected 180 |
| --- | --- | --- | --- |
| 960x540 | q14 | 63 KB | 11 MB |
| 854x480 | q15 | 47 KB | 8 MB |
| 768x432 | q16 | 35 KB | 6 MB |

Chose 768x432 q16.
Actual output after the grade fix: 6.3 MB, then 7.3 MB.
The spread sample projected accurately, unlike proof 01's.

768 is lower than proof 01's 960 despite carrying three channels, because the halftone cell is 5.2px against the dither's 2.4px.
Roughly half the effective resolution needs roughly half the source.

## 3. Bugs found

### Crop marks rendered at zero size

The marks are `<i>` elements sized 26x26 with pseudo-element rules.
`<i>` is inline by default, and width and height do not apply to inline boxes, so they collapsed to nothing.

Fix: `display: block`.

Two follow-ons once they were visible:

- The top pair sat at `top: 14px`, underneath the opaque masthead. Moved to 74px.
- A 1px ink hairline at 55% opacity is invisible over a busy halftone. Added `box-shadow: 0 0 0 1px var(--paper)` so the mark keeps a paper halo and stays thin, which is the point of a crop mark.

### One pixel of horizontal overflow in reduced motion

`document.documentElement.scrollWidth` reported 1441 in a 1440 viewport, and only in reduced motion.
Proof 01 did not have it.

No element's bounding rect exceeded the viewport, so the cause was a pseudo-element.
Isolated by injecting `display: none` rules one suspect at a time and re-measuring: `.beat::after`, the magenta keyline.

The reduced-motion rule set `.beat` to `position: static`.
An absolutely positioned `::after` then resolves against the nearest *positioned* ancestor, which became `.flight__viewport`.
So `.beat--right::after { right: -1px }` was measured against the viewport rather than the panel, and pushed the document one pixel wider.

Fix: `position: relative` with `inset: auto`.
Identical layout, but the beat is a containing block again.

Worth noting why this was not merely cosmetic.
`overflow-x: hidden` stops wheel and trackpad scrolling but remains scrollable programmatically, which was how it was confirmed: `window.scrollTo(9999, 0)` left `scrollX` at 1 on proof 02 and 0 on proof 01.

## 4. Verification

| Check | Result |
| --- | --- |
| Frame at scroll start | `001 / 180` |
| Frame at scroll end | `180 / 180` |
| Desktop frames requested at 390x844 | 0 |
| Mobile frames requested at 390x844 | 180 |
| Reduced-motion stage height | 2113px, nothing clipped |
| Horizontal scroll possible | no |
| Console errors | none |

Screenshots taken at scroll positions 0, 0.28, 0.55 and 0.85 on desktop, at 0.28 on a 390x844 phone, and full-page in reduced motion.
A 560x400 crop of one corner was inspected at 1:1 to confirm the rosette resolves into distinct C, M, Y and K dots rather than mush.

## 5. Not done

- **Four texture samples per fragment.** Not profiled. On a low-end phone this may well be the bottleneck; a single sample shared across screens would be cheaper but less correct.
- **No dot gain compensation.** Real presses spread ink and the midtones print darker than specified. `uSpread` exists as a knob but is only used for antialiasing.
- **No WebP or AVIF tier**, same gap as proof 01.
- **Only Chromium.** The 2D fallback here drops the halftone entirely and shows a plain colour image, which is a much larger visual downgrade than proof 01's fallback. It has never been exercised.
- **The name QUARTO is a placeholder** and has not been trademark-checked.
