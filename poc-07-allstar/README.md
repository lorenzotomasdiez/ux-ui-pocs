# Study 07 - All Star Burgers

A commercial landing page for a burger brand that does not exist, built on one fifteen-second generated clip in which a cheeseburger rises off a sheet of paper, comes apart in mid air, reassembles, and lands in a takeaway box beside a carton of fries and a bottle of cola.

The hero, the ingredient teardown and the packshot are not three sections.
They are one pinned canvas playing one continuous frame sequence, with three blocks of copy fading across it at frame numbers.

Open `index.html` from a local server.

```
python3 -m http.server 8000
open http://localhost:8000/poc-07-allstar/
```

The frames are in the repository, so a clone runs it.
To rebuild them from your own footage:

```
tools/extract-frames.sh -i your.mp4 -o poc-07-allstar/frames \
  -n 180 -p product -W 752 -H 416 -c webp -q 72 -r 104
```

## Why this study exists

The six studies before this one are arguments about type over moving images, wearing a product page as a costume.
This one is the product page.
It is the first in the set with a brand, a menu, three prices and four calls to action, and the first whose job is to make you want the thing rather than to demonstrate something about the thing.

That changes what a measurement is for.
Study 06 measured the film's light in order to guarantee a contrast ratio, which is a correctness argument.
Study 07 measures the film's geometry in order to hang a caption off a piece of food, which is a craft argument: nothing breaks if the caption is forty pixels adrift, it just looks like nobody checked.

## What is new

**The ingredient labels are placed by measuring the burger.**
The manifest carries a new probe - 104 bands per frame, each the mean luminance of one horizontal slice - and the page thresholds it at load to find the layers.
Four labels, positioned per frame from the luminance-weighted centroid of the layer each one names.
Across the labelled passage the toasted heel travels 9.7% of frame height and the garnish 5.6%; a caption pinned to the middle of either range is nearly forty pixels adrift at each end of the scrub.

**The passage those labels are shown in was found, not chosen.**
Frames 55 to 106 is the longest unbroken run in which the detector reads exactly four layers.
It starts where the sheet of paper slides out of shot and stops reading as a fifth layer, and it ends where the lid of the box rises into the frame and becomes one.
Outside it, no labels: a page that captions four layers while the picture shows three is describing something that is not there.

**Three acts, one canvas, no seek.**
The obvious build is three sticky sections, and it puts a visible cut at every boundary because the burger is at frame 60 at the bottom of one and frame 0 at the top of the next.
Here the film runs once, continuously, and the acts are copy with in and out frame numbers.

**Where the copy can stand is measured too.**
Reduced to 94 columns, the subject occupies 30.9% to 69.1% of frame width through the teardown, 25.5% to 69.1% at the hero, and 8.5% to 89.4% in the packshot.
The teardown therefore has a column on each side and keeps the film centred at full size; the other two do not, so the stage steps aside - right for the hero, left for the packshot - and the amount it steps is set by those numbers rather than by dragging it until it looked right.

**The film has no edge.**
A frame of this clip is a lit grey backdrop falling off to its corners, not black, so on a near-black page it draws a rectangle - and at the hero that rectangle runs straight through the headline.
No page colour fixes a gradient. The canvas is masked instead, fading to transparent at its own boundary, over distances the probe says cannot reach the food: 5% horizontally, and 3% vertically because the crown comes within 2.9% of the top edge.

**The brand colour is read off the food.**
`--accent` is the median hue of every saturated pixel in the closing packshot, computed at load from decoded pixels.
On this footage that is hue 31, which becomes `#e88317`.
Saturation and lightness are fixed rather than measured, because the accent carries button labels and a focus ring and the film has no opinion about the 4.5:1 those need.

## Comparison across the set

| | 06 | 07 |
| --- | --- | --- |
| The page is | An argument about type | A page that sells something |
| Measured | Light, to certify contrast | Geometry, to place captions |
| Probe | 9x15 grid of maxima | 104 bands of means, plus the grid |
| Solver decides | Which of 24 slots the type stands in | Which frames may be captioned at all |
| Sections | Hero, flight, claim, spec | One pinned reel carrying three acts |
| Stage | Fixed, centred | Scaled and stepped per act |
| Film's edge | A deliberate hard boundary | Masked away to nothing |
| Accent from | 240 plate samples | The median hue of the food |
| Frames | 120 at 720x1200 | 180 at 752x416 |
| Payload | 3.4 MB / 1.3 MB | 4.9 MB / 1.6 MB |

## Files

```
index.html          the page
src/site.css        the whole visual language
src/reel.js         the pin, the three acts, the label placement
src/layers.js       the band detector and the accent derivation
src/draw.js         drawImage, and the note on why the stage moves in CSS
src/frames.js       the progressive loader, identical to studies 04-06
frames/manifest.json  frame count, tiers, plates, grid probe, row probe
docs/NOTES.md       the build log, including what was wrong first
```

## About the footage

The clip was generated with Grok. There is no watermark on it and nothing was cropped.
The grade is study 04's `product` profile: a small contrast, saturation and sharpen pass and no colour remap, because on a page where the image is the product the image is evidence.

**All Star Burgers does not exist.** The brand, the three burgers, the prices and every line of copy are invented for this study.
There is one burger in the film, and the three cards in the lineup are three frames of that one burger rather than three products.
Nothing on the page is for sale and no claim on it is about anything real.
