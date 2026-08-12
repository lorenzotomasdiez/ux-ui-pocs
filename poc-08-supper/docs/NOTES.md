# Study 08 - Notes

The build log, in the order the problems turned up. This study started as "clone 07 and point it at the new clip", and the interest is entirely in which parts of that did not survive contact with the footage.

## 0. What the material turned out to be

10.005 s, 240 frames, 1280×720, h264. Same three-act arc as study 07 - whole burger, layers separate in mid air, reassembles into a box with fries and a bottle - and almost nothing else in common.

Three differences, in the order they caused trouble:

- The background is a restaurant with the lights on. Out-of-focus bar, bokeh highlights, a wall.
- The burger sits on a sheet of crumpled white paper. It is the brightest object in the frame and it runs the full width of the picture.
- The clip is topped and tailed with generator artefacts.

The first two break study 07's two central mechanisms. The third is just mess.

## 1. The letterbox that animates

Measured row by row across all 240 source frames: frames 0-11 open from a letterbox that shrinks from 87 rows to zero, and frames 224-239 carry between six and twelve rows of black along the bottom.

`cropdetect` reports `1280:720:0:0` and is not wrong: most frames have no bars at all.

A crop to the worst case would cost 12% of every good frame in the clip to accommodate twelve bad ones, so the fix is to discard those frames. `-T start:duration` was added to the extractor for it, as input options rather than a filter so the decoder skips them rather than decoding and dropping them.

The subtle part is that `-T` also has to rewrite `DURATION`, because everything downstream resamples against it. A clip trimmed to 8.4 s but resampled as if it were 10 emits its last thirty frames as duplicates of frames that are no longer in the input.

**Off by one, twice.** The first trim was `0.5:8.833`, computed as frames 12 to 224 at 24 fps, which includes frame 224 - the first bad one. It shipped nine black rows into ten emitted frames and was caught by a probe assertion rather than by looking. `0.6:8.4` has margin at both ends and the tail of this clip is a static hold, so the margin costs nothing.

## 2. The full-width row mean measures the room

Study 07's probe is 104 bands of mean luminance across the whole frame width. Its argument for the mean over the maximum is in `tools/extract-frames.sh` and it still holds. What does not hold is the assumption underneath it: that everything in the row which is not the subject contributes nothing.

Swept across every threshold from 0.20 to 0.70 on this clip, the full-width probe never separates four layers. What it finds is the crown, the cheese, and the paper. It misses the patty completely, because the patty is dark brown and the lit wall behind it is brighter than it is, so the band containing the patty reads lower than the band above it containing nothing but background.

That is the failure mode worth writing down: it does not fail loudly. It returns three clean components, in plausible places, on a stable run of ninety-three frames. A page that trusted it would have captioned the crown, the cheese and a sheet of paper, and looked entirely correct while doing it.

## 3. The core, and how wide it should be

The fix is to stop averaging the subject with the furniture: restrict the probe to a centred core of the frame width.

Swept at 1.00, 0.60, 0.50, 0.44 and 0.38 of the width, against every threshold from 0.20 to 0.70:

```
core 1.00   best: 3 layers, 93 frames   (and the three are wrong)
core 0.60   best: 3 layers, 73 frames
core 0.50   best: 4 layers, 43 frames
core 0.44   best: 4 layers, 43 frames
core 0.38   best: 4 layers, 53 frames   (but the window drifts late)
```

0.50 and 0.44 return the identical window, which is the useful result: the answer is not sensitive to the exact core, so the core is not a tuned constant.

It is also independently measurable. Reduced to 94 columns over the vertical band above the paper, the subject spans 29.8% to 68.1% of frame width across the whole passage. A centred 50% window is 25% to 75%, which clears it by five points on each side.

## 4. The threshold has less margin than 07's

Fine sweep of the band threshold, longest unbroken four-layer run:

```
0.24  46-87 (42)     0.30  40-87 (48)     0.36  39-87 (49)
0.25  45-87 (43)     0.31  38-62 (25)     0.37  38-87 (50)
0.26  45-87 (43)     0.32  37-54 (18)     0.38  36-63 (28)
0.27  45-87 (43)     0.33  52-87 (36)     0.39  35-53 (19)
0.28  44-87 (44)     0.34  49-87 (39)     0.42  50-112 (63, spurious)
0.29  41-87 (47)     0.35  42-87 (46)
```

The end of the run is at frame 87 for every value from 0.24 to 0.37, which is a real boundary in the film: the lid of the box rises into the bottom of the frame there. The start wanders, and above 0.30 single frames start dropping out of the middle of the run and it fragments.

Shipped at 0.27, the middle of the flat plateau from 0.24 to 0.28.

Study 07's read held from 0.22 to 0.30 with no fragmentation anywhere inside it. This one has a narrower usable band and a cliff on one side of it. Lit backgrounds cost margin as well as effort.

The 0.42 run of 63 frames is longer than any of these and is not a four-layer read at all - it runs to frame 112, well past the box arriving, and is finding edges of the packaging. A sweep that optimises run length without looking at what it found will pick it.

## 5. There is nowhere dark to put the type

This is the finding.

Study 06 built a solver that scored twenty-four candidate slots against the film's own peak luminance and put the headline in whichever measured darkest. Study 07 did not need it: its subject sat in a measured band and the page stepped the picture aside and stood on its own black.

Run study 06's question against this footage and the answer is that there is no answer. Every rectangle in this frame large enough to hold a headline, in every act, contains at least one pixel at 255:

```
hero   left 34%, frames 0-30      peak 255 at frame 0     1.0:1 bare
stack  left 34%, frames 32-100    peak 255 at frame 32    1.0:1 bare
stack  rail, right 32%            peak 255 at frame 32    1.0:1 bare
combo  right 40%, frames 106-168  peak 255 at frame 106   1.0:1 bare
```

The paper is clipped white, the shoulder of the bottle is clipped, and so are several of the bokeh highlights along the bar. The only region in the entire clip that measured usable was the left 22% at the hero, at 157, and 22% of a viewport is not a column for a 64px headline.

So the third answer, and the one a commercial art director would have reached for before either of the other two: darken the picture. The page computes how much. The scrim composites over the frame, a pixel at `peak` becomes `peak * (1 - a)`, and the requirement is that the result lands at or below the grey that still clears 4.5:1 against white - which is 118, solved by walking the 8-bit sRGB ramp. Rearranged, `a = 1 - 118 / peak`, and if the region is already dark enough the page adds nothing.

On this clip every act needs 54%. That number is uninteresting; that the page arrived at it rather than a designer is the point, and on the next clip it will be a different number.

The label rail gets its own measurement over its own rectangle, and it has to: the bottom label sits at 88% of frame height, which on this footage is directly on the paper. A single scrim sized for the headline column would have left one of four labels white on white.

## 6. Three numbers that have to agree

The rectangle the scrim is measured over, the distance the CSS gradient holds full opacity for, and the width of the copy column. They are declared in three files and nothing enforces them.

Breaking the invariant is silent in the worst way: the gradient still looks like a scrim, the console still reports 4.5:1, and the last word of the longest line sits in a region nobody measured. It is study 06's containment problem arriving from the other direction - there the certified rectangle was fine and the type overflowed it, here the type is fine and the certificate does not cover it.

It is written down in a comment in each of the three places. That is not enforcement and I am not pretending it is.

## 7. The 84rem bug, which was study 07's

Porting the layout is what found it.

Both studies cap their copy columns in `vw`, because what the columns are keeping clear of is the film and the film is as wide as the window. Both studies also had `max-width: 84rem; margin: 0 auto` on the acts, inherited from the page's text grid.

At 1440px, which is the width the pages were designed and screenshotted at, that box pushes the copy 48px right and the resulting overlap is a hairline nobody would call. At 2000px the column starts at 400px, the subject starts at 618px, and study 07's 23vw stack column runs 240px into the burger.

For study 08 it is worse than cosmetic, because the scrim's hold distance is a percentage of the gradient's own box. Inside an 84rem container the gradient's 34% is not the viewport's 34%, so the region that gets darkened and the region that was measured are different rectangles at every width above 84rem.

Both studies' acts are now full bleed. Study 07 was re-verified after the change.

## 8. What was carried over unchanged, and what that shows

`frames.js`, `draw.js`, the progressive loader, the device tiering, the damping constants, the envelope, the pin geometry, the accent derivation, the label placement, the narrow-viewport relocation, the flat fallback.

The accent is the one worth noting. It is not tuned to anything: it takes the median hue of every saturated pixel in the closing packshot. Study 07's clip returns 31.1. This clip - different generator, different lighting, different background, different bottle - returns 31.4. Two independent measurements of what colour a cheeseburger is, agreeing to within a third of a degree.

## 9. Verification

Headless Chromium, the same harness study 07 was checked with:

- **All 168 frames reachable** across 600 scroll steps.
- **No page errors** in a full scrub.
- **No horizontal overflow** at 1920, 1600, 1440, 1280, 1024, 900, 768, 600, 430, 390 and 320px, four scroll positions each.
- **A 390px touch viewport requests the mobile tier only.** Zero desktop frames.
- **Reduced motion** snaps to frame 168 with no damping; faded-out acts are `inert`.
- **Every frame request blocked** puts the page into `is-flat` with all three acts laid out as stacked copy and no overflow.
- The four-layer window, all four scrim figures and the accent are printed to the console at load and match the offline analysis.
- `node tools/check-comments.mjs` clean across 39 files.

## 10. Not done

- Chromium only. Neither this study nor 07 has been through WebKit or Firefox, and both mask their canvas with `mask-composite`, which is the declaration most likely to differ.
- Above 84rem the nav is still on the page's text grid while the acts are full bleed, so on a 2000px display the brand mark and the hero headline do not share a left edge. It is a legitimate pattern and it looks like an accident.
- The three menu cards are three frames of one burger, disclosed in the colophon and still the weakest thing on the page.
- 5.1 MB is the heaviest desktop payload in the set. This clip's background is busy where study 07's was black, and busy compresses worse.
- The Coca-Cola bottle. Disclosed rather than solved; see the README.
- Nothing checks the invariant in section 6. A test that rendered the copy column and asserted its right edge fell inside the measured rectangle would be maybe thirty lines and is the obvious next thing.
