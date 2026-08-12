# Study 08 - Supper Club

Study 07's page, on footage with the lights on.

Same architecture, same brand language, same two things measured out of the film: where the layers of the burger are, and what colour the brand is. What changes is that this clip is shot in a restaurant rather than a studio, and almost everything study 07 got for free has to be paid for.

Open `index.html` from a local server.

```
python3 -m http.server 8000
open http://localhost:8000/poc-08-supper/
```

The frames are in the repository, so a clone runs it.
To rebuild them from your own footage:

```
tools/extract-frames.sh -i your.mp4 -o poc-08-supper/frames \
  -n 168 -p product -W 1024 -H 576 -c webp -q 70 -r 104 -R 0.5 -T 0.6:8.4
```

## Why this study exists

Study 07 measured its film and made a page out of the measurements, and the honest question about a page like that is whether the measurements were doing the work or whether the footage was just easy.

This is the same page pointed at footage that is not easy. Same subject, same three-act arc, same generator category, and three specific differences: there is a lit bar behind the burger, the burger is sitting on a sheet of crumpled white paper that is the brightest object in the frame, and the clip arrives topped and tailed with generator artefacts.

Two of study 07's mechanisms fail outright on it. One of them fails in a way the page can detect, and one fails silently, which is the more interesting of the two.

## What is new

**The row probe grows a core.**
Study 07 reduced each frame to 104 bands of mean luminance across the full width, which worked because everything in the row that was not the burger was black. Here a full-width mean measures the room: swept across every threshold from 0.20 to 0.70 it never separates four layers, because it finds the crown, the cheese and the paper and misses the patty entirely — the patty is brown and the wall behind it is brighter than it is. Restricted to the middle half of the frame, the same reduction separates all four across 43 consecutive frames. `-R` in the extractor is that restriction, and the core is measured: the subject spans 29.8% to 68.1% of frame width through the passage, so a centred 50% window clears it by five points either side and the read is unchanged at 44%.

**The scrim is measured, because there is nowhere dark to stand.**
Study 06 scored twenty-four slots and moved its type to the darkest. Study 07 moved the picture instead. Neither is available here: every rectangle in this frame large enough to hold a headline contains a pixel at 255, so white type on any of them measures 1.0:1. The page darkens the picture under each block of copy instead, by the smallest alpha that clears 4.5:1 against the brightest pixel that block will ever cover, computed at load from the 9×5 peak grid study 06 built. On this footage that is 54% for all three acts, and the four ingredient labels get their own figure over their own rectangle — the bottom one sits on the paper, and a scrim sized for the headline column would have left it white on white.

**The trim.**
The first twelve frames of the source open from an animated letterbox and the last sixteen carry nine rows of black along the bottom. Those are the generator clearing its throat, not footage. A crop cannot fix it, because the opening bars animate from 87 rows to zero and cropping to the worst case would cost 12% of every good frame to accommodate twelve bad ones. `-T` discards them and rewrites the duration everything downstream resamples against.

**The cheese gets a label.**
Study 07's notes record that its clip never separated cheese from patty at any threshold, so its page merged them into one caption rather than claim a layer the picture did not show. Here the slice hangs clear on its own strings for forty-three frames. The copy follows the film in both studies; the film is what changed.

**A bug in study 07, found by porting it.**
The acts were laid out in a centred 84rem box while the columns that keep the copy clear of the food are in `vw`. At 1440px, the width the page was designed at, that pushes the copy 48px right and the overlap is a hairline. At 2000px the column starts at 400px, the subject starts at 618px, and a 23vw column runs 240px into the burger. Both studies are now full bleed in their acts. It was invisible at the design width and obvious on a large display, which is the whole category of bug that porting a layout to new material catches.

## Comparison across the set

| | 06 | 07 | 08 |
| --- | --- | --- | --- |
| Footage | Studio, one lamp | Studio, matte black | A restaurant, lights on |
| Type over the film | Moved to the dark | Picture moved instead | Neither; scrim added |
| Legibility device | None, by design | None needed | A measured scrim, 54% |
| Row probe | none | Full width | Middle half |
| Layers found | n/a | 4, cheese merged | 4, cheese its own |
| Labelled passage | n/a | 55–106 of 180 | 45–87 of 168 |
| Accent hue | 27 (plates) | 31.1 (the food) | 31.4 (the food) |
| Stage | Fixed | Scales and steps aside | Full bleed, slow push |
| Frames | 120 at 720×1200 | 180 at 752×416 | 168 at 1024×576 |
| Payload | 3.4 MB / 1.3 MB | 4.9 MB / 1.6 MB | 5.1 MB / 2.3 MB |

## Files

```
index.html          the page
src/site.css        the whole visual language, including the scrim
src/reel.js         the pin, the three acts, the label and scrim placement
src/layers.js       the band detector, the peak grid, the accent derivation
src/draw.js         drawImage
src/frames.js       the progressive loader, identical to studies 04-07
frames/manifest.json  frame count, tiers, plates, grid probe, core row probe
docs/NOTES.md       the build log, including what was wrong first
```

## About the footage

A single ten-second clip, 1280×720, generated for this study. Graded with study 04's `product` profile: a small contrast, saturation and sharpen pass, no colour remap.

**Supper Club does not exist.** The brand, the three burgers, the prices and every line of copy are invented. There is one burger in the film, and the three cards in the menu are three frames of that one burger rather than three products.

**The bottle in the closing shot is a Coca-Cola bottle**, with the wordmark legible on it. The generator put it there and it has not been removed, blurred or painted out, because nothing in this repository falsifies its footage. That is a real trademark belonging to a real company, appearing here beside an invented brand, with no endorsement or affiliation of any kind. Anyone reusing this on a page that is actually for sale should recut the shot rather than retouch it.
