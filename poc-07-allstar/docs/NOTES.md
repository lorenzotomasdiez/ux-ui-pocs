# Study 07 - Notes

The build log, in the order the problems turned up, including the ones that were wrong first.

## 0. What the material turned out to be

15.04 s, 361 frames, 752x416, h264, generated with Grok. No watermark, so no crop.

The clip has no cut in it and one continuous action, which is the whole reason the page is shaped the way it is.
Read at 24 fps the beats are:

- 0-40, the burger whole on a sheet of white paper
- 40-100, it lifts and starts separating
- 100-195, four layers floating, drifting slowly
- 195-240, the layers close up and a black box rises into frame
- 240-300, fries and then a bottle of cola arrive
- 300-361, the packshot, holding

Resampled to 180 frames those land at roughly half those numbers, and every frame reference in the code is in the 180-frame space.

## 1. The resolution is the source's, and that is a real limit

752x416 is small for a hero. The temptation is to upscale on extraction so the stage is sharp on a 1440px window, which produces a bigger file containing exactly the same information plus interpolation error.
So the tiers are 752x416 and 376x208, the frame is shown at about 1.9x on a wide desktop, and it is soft.
That is the footage. It is written down in the spec table on the page rather than hidden.

## 2. Codec, and the extractor's own note being wrong here

`extract-frames.sh` says JPEG is the right default for photographic and generated footage, where the two formats land within a few percent, and that WebP is for screen recordings.
On this clip that is not true. Measured on one frame at 752x416, RGB SSIM against the ungraded reference:

```
jpg  q4     50,900 bytes   0.9486
jpg  q6     39,886        0.9426
jpg  q8     33,026        0.9359
jpg  q10    28,880        0.9304
webp q76    25,734        0.9400
webp q80    29,728        0.9454
webp q84    34,150        0.9490
```

WebP q84 matches JPEG q4's quality for 33% fewer bytes, and WebP q76 beats JPEG q8 for 22% fewer.
That is a much wider margin than "a few percent", and the reason is the frame rather than the codec: four fifths of this picture is a smooth near-black gradient with no detail in it, which is the case DCT blocks handle worst and WebP's predictors handle well.

Shipped at q72, which is 4.9 MB for the desktop tier. q80 was 5.9 MB and the difference is not visible at 1.9x upscale, where the resample is already the limit.

The note in the extractor has not been rewritten, because it is accurate about the footage it was written for. This is a counterexample and it belongs here.

## 3. The 9x15 grid cannot find a burger layer

The obvious first attempt was to reuse study 06's probe.
It cannot answer this question. At 752x416 the grid is 9x5, so a cell is 46 px tall, and the gap that opens between the patty and the garnish is about 30 px at its widest.
Two layers and the void between them land in one cell.

So the vertical axis got its own probe at 104 bands, one per four source rows, added to `extract-frames.sh` behind a `-r` flag so no earlier study's manifest changes.

## 4. The mean, and why it is not the maximum

Study 06 argued at length that the probe must be a maximum, because "can I put white type here" is decided by the single brightest pixel under a glyph.

That argument does not transfer and I started by assuming it did.
This probe answers "how much subject is on this band", and a maximum is useless for it: the clip throws speculars off wet ketchup and off the shoulder of the cola bottle, and any band containing one reports 255.
Ten consecutive bands at 255 describe a burger and a background equally well.

The mean ignores one hot pixel and rises with how much of the band is lit. Across the exploded passage the band peaks run 61-69 against 5-8 in the gaps.
An order of magnitude, out of one byte.

Both reductions are now in the extractor, for the two different questions, and the comment there says which is which.

## 5. Four layers, not six, and the labels had to be rewritten for it

The copy I drafted first had six labels: crown, cheese, patty, onion, pickle, heel.
The film resolves four. The cheese never gets its own gap from the patty and the onion never gets one from the pickle, at any threshold that also keeps the four real layers apart.

Captioning a layer the picture does not separate is exactly the failure this study exists to avoid, so the copy was cut to what the film shows:

```
01  Sesame crown
02  Double smash, aged cheddar
03  Red onion, dill pickle
04  Toasted heel, house ketchup
```

## 6. The threshold, and the sheet of paper

Detection is a relative threshold at 0.26 of the frame's own brightest band, connected components of at least two bands, luminance-weighted centroid.

Relative because the clip's exposure is not constant - it opens on lit white paper and closes on a matte black box, and the peak band value runs 70 to 120.
An absolute cut calibrated on the middle finds five layers at one end and one at the other.

The constant was chosen by sweeping it, not by taste. Below 0.22 the vignette joins the subject and the layers fuse. Above 0.30 the garnish splits into onion and pickle on some frames and not others, and a label that exists for eleven frames in the middle of a scrub is worse than no label.

Two attempts at making the labelled window longer failed and are worth recording:

- **Merging the smallest gap when more than four components are found.** Looks principled, is not. The extra component at frames 43-54 is the sheet of paper at the bottom of the frame, and merging by gap size fused the two garnish layers instead and threw the labels 17% of frame height off in one frame.
- **Temporal tracking from a seed frame.** Better, and still wrong at the same frames, because the nearest component to last frame's heel is sometimes the paper.

The answer was to stop trying to extend the window. Frames 55 to 106 is where the film actually shows four layers, and that is 52 frames, which is 29% of the scroll. It is enough.

## 7. The window is found, not written down

`LayerProbe.solve` returns the longest unbroken run of frames with exactly four components.
There is no frame number in `layers.js`.

That is not decoration. Both boundaries are events - the paper leaving, the lid arriving - and neither is a number I would have guessed correctly by scrubbing.
Change the footage and the window moves; change the threshold and the window moves; the page reports whichever one it found to the console at load.

## 8. One pinned section, not three

Three sticky sections for hero, teardown and packshot is the obvious build and it puts a cut at every boundary: the burger is at frame 60 at the bottom of section two and at frame 0 at the top of section three, and no easing hides that.

One 620vh spacer, one 100vh pin, one canvas, and the acts are copy with `in` and `out` frame numbers.
520 viewport heights of travel for 180 frames is about 26 px of scroll per frame on a 900px window - under 15 the sequence stutters on a mouse wheel, over 40 the page feels like it is holding you hostage.

The cost is real and worth naming: the acts cannot be authored as independent sections, they all live inside the pin, and their copy has to fit a viewport rather than flow.

**Bug, caught in the first screenshot pass.** The envelope function returns 0 for `x <= from`, and the hero act had `from: 0`. The entire hero copy block never rendered at any scroll position, on a page whose first screen is the hero. It survived writing, review and a full load because a hero of nothing but a burger on black still looks deliberate.

## 9. The stage moves, and how far is measured

Reduced to 94 columns and thresholded the same way the bands are, the subject spans:

```
hero    (frames 0-30)     25.5% .. 69.1% of frame width
stack   (frames 55-106)   30.9% .. 69.1%
combo   (frames 130-179)   8.5% .. 89.4%
```

The teardown has 31% clear on the left and 31% clear on the right, so it stays centred at full size and gets a title column and a label column for free.
The hero and the packshot do not, so the stage scales and steps aside.

The packshot's numbers were checked twice because the first pair was wrong in a way a screenshot showed immediately: at scale 0.74 stepped 16%, the stage's own left edge lands at -43px and the fries are cut off by the window rather than by a composition.
The constraint is `720 + 1440x - 720s >= 0`, and 0.72 stepped 13% clears it by 15px.

The alternative for the packshot was to put the copy above the box, in the 17.3% of frame height the row probe says is clear.
On a 900px window that is 130 px between the nav and the lid, for a headline, a paragraph, a price and a button. Measuring it is what made it obvious it would not fit.

## 10. The film had a visible rectangle around it

The worst-looking defect in the first build, and not one I anticipated.

A frame of this clip is not black at its border. It is a lit grey backdrop falling off towards the corners, running roughly #0d0d0d to #1c1c1c depending on where you sample.
Dropped onto a #060606 page it draws a hard rectangle, and at the hero, where the stage is at 82% and stepped right, that rectangle runs straight through the middle of the word BUILT.

There is no page colour that fixes it, because the frame's border is a gradient and a page is one value.
Raising `--ink` to match the frame's darkest corner just moves which frames show the seam.

The fix is a mask on the canvas: it fades to fully transparent at its own boundary and the page shows through, which is correct on every frame of every clip rather than tuned to this one.
The distances come from the probe. 5% horizontally cannot reach the food at any point in the film. Vertically it is 3% and not 5%, because the crown comes within 2.9% of the top edge and at 5% the mask would be eating sesame seeds.

## 11. The accent is the food

`--accent` is the median hue of every pixel in the closing packshot with saturation above 0.35 and lightness between 0.25 and 0.75, decoded to a 96px thumbnail at load.
On this footage: hue 31.1 from 989 qualifying pixels, which becomes `#e88317`.

The median and not the mean, because hue is an angle - a mean is meaningless across the wrap, and this frame has a red ketchup population and a yellow fries population whose average is neither of them.

Saturation and lightness are fixed at 0.82 and 0.50 rather than measured.
That is deliberate and it is the part that would be easy to get wrong: the accent carries button labels and the focus ring, and the film has no opinion about the 4.5:1 those need.
Fixing lightness at 0.50 is what makes `.btn--solid` legible with black type at 7.8:1 rather than white type at 2.4:1, and that ratio is a property of the derivation rather than of the CSS rule.

The declared value in `:root` is what the derivation returns on this footage, so the page is correct before the frames land and correct after.

## 12. The renderer still does nothing

`drawImage`, carried from study 06. No WebGL, no shader, no context to lose.

One thing this study needed that 06 did not: the stage moves between acts.
Redrawing the frame at a new rect every tick repaints 313,000 pixels to express a transform. Instead the canvas paints at a fixed rect and the element is transformed in CSS, off the main thread.

## 13. Verification

Headless Chromium, against the shipped page:

- **All 180 frames reachable**, in 600 scroll steps across the reel. The failure this checks for is study 04's frozen flight, where a stretch of the sequence was unreachable at any scroll position.
- **No page errors** anywhere in a full scrub.
- **No horizontal overflow** at 1920, 1600, 1440, 1280, 1024, 900, 768, 600, 430, 390 and 320px, each sampled at four points in the reel. It failed this first: `.spec__grid` and `.cards` used `minmax(19rem, 1fr)`, and at 320px a 304px track does not fit a 280px container, which auto-fit cannot fix on its own. `minmax(min(19rem, 100%), 1fr)`.
- **A 390px touch viewport requests the mobile tier and nothing else.** Zero desktop frames.
- **Reduced motion** snaps to frame 180 at the end of the reel with no damping, and the two faded-out acts are `inert` rather than merely transparent, so their calls to action are not tab stops sitting invisibly over the live one.
- **Every frame request blocked** puts the page into `is-flat`: the reel collapses, all three acts lay out as stacked copy, no overflow. That is study 04's black-rectangle defect, checked rather than assumed.
- The four-layer window and the accent are printed to the console at load and match the offline analysis: frames 55-106, 52 of 180, hue 31 either way.
- `node tools/check-comments.mjs` clean across 34 files.

The narrow layout below 900px works and is not the subject of this study. The labels move out of the picture into a list under it, the stage is blown up to 1.4x through the teardown - which the 30.9%-69.1% measurement says is free - and dropped to 0.88 for the packshot, which has nothing spare to crop.

Not checked: a real trackpad, which is the gap study 04's worst defect came through.

## 13a. The 84rem bug, found by study 08

Added after the fact. Study 08 is this page ported to different footage, and porting it found a defect here that this study's own verification had missed.

The copy columns are capped in `vw`, because what they are keeping clear of is the film and the film is as wide as the window. The acts were also laid out in a centred `84rem` box, inherited from the page's text grid.

Below 84rem those agree. Above it they diverge, and the divergence is linear in how much wider the window is than 1344px. At 1440, the only width this page had ever been screenshotted at, the box pushes the copy 48px right and the overlap with the burger is a hairline. At 2000px the stack column starts at 400px, the subject starts at 618px, and a 23vw column runs 240px into the food.

The acts are now full bleed and this page was re-verified after the change. The failure is worth naming as a category: a layout whose correctness depends on two length units agreeing will be correct at exactly the width it was designed at, and the design width is the one width nobody re-checks.

## 14. Not done

- Not tested in WebKit or Firefox. Study 06 was; this one has only been through Chromium.
- The mask uses `mask-composite: intersect` with a `-webkit-mask-composite: source-in` fallback and neither has been verified outside Chromium.
- The three lineup cards are three frames of one burger. It is disclosed in the colophon and it is still the weakest thing on the page: a real lineup needs three shoots.
- 4.9 MB is the second heaviest payload in the set, for a picture that is soft at desktop size. Both of those are the source's resolution and there is no fix that is not a different clip.
- Nothing on this page tests what happens when the copy does not fit its act at some viewport. Study 06 had a containment check that withdrew the placement; this one does not, and the acts would simply overlap the food.
