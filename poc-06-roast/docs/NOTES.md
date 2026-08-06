# Study 06 - Notes

Working notes, in the order the decisions were forced.

## 0. What the material turned out to be

It looked like a turntable.
A coffee bag on a dark set, five seconds, and the obvious reading is that the object rotates while you scroll.

It does not.
Measuring the silhouette across the clip shows the bag barely turning, and measuring the brightest region of each frame shows the actual event: the key light starts centre-right at 34% frame height, travels to the far left, climbs to the top of the frame, blooms against the wall around frame 82, and falls away leaving the floor warm.
Mean frame luminance runs 0.13 to 0.28 and back to 0.24.

So it is not a rotation, it is a lighting event, and the object is almost incidental to it.
Everything below follows from taking that seriously.

The check for whether the clip loops is worth keeping: frame 1 against frame 121 differs by 41 mean levels where neighbouring frames differ by 3.
It is not a loop, so nothing in the page may assume the end returns to the beginning.

## 1. The question the whole set has been dodging

Every study in this set has put type over a moving image, and every one has answered the legibility problem by adding something.
A shadow pool, a paper panel, a frosted plate, a dimmed surround, and finally study 05's refusal to overlap at all.

Those are five compositional answers to a measurement problem.
A frame is not uniformly bright.
It has dark parts.
If you knew where they were, you would not need a device.

That is the whole study, and it is why the extractor grew a light probe.

## 2. The probe, and the worst defect in the proof

The extractor writes a coarse luminance grid for every frame into the manifest: nine columns wide, as many rows as makes the cells square, one byte per cell.
For a 120-frame sequence that is 32 KB, less than one of its frames.

**The first version area-averaged, and that is the wrong reduction.**

The question a caller is asking is "can I put white type here", and one bright pixel under one glyph ruins it.
An 80×80 cell is 6400 pixels, so a five-pixel specular streak at 240 inside a field of 40 averages to 40.15 and is invisible.

This shipped.
The later beats were certified at 9.0:1 by the averaged probe and measured **1.1:1** against actual decoded pixels, because the bag's lit base sat inside the block.
It survived a full screenshot review, twice, because the bright part of the block happened to be the part the text did not cover — so the page *looked* right while the number next to it was false.

Measured over the whole clip, the average understates the true per-cell peak by 52 levels on average and by as much as 217.

The fix is a cascade of 3×3 morphological dilations, one per pixel of cell radius, followed by a nearest-neighbour reduction that samples the middle of each cell.
After N dilations that sample equals the maximum over a (2N+1) square, so at N = half the cell width it is the maximum over the cell.
Verified against a brute-force per-cell maximum over all 16,200 cells: it never under-reports by more than 1 in 255, and where it errs it errs high.

A maximum has the opposite failure to an average — it condemns a slot because of one bright pixel nothing will cover — and that is the direction to be wrong in.

## 3. The probe reads the frames that ship, not the source

Probing the source video and then shipping WebP left the probe under-reporting the delivered pixels by up to 12 levels in 255.
Lossy compression can make a peak *brighter* than the original; ringing overshoots.

That is a silent erosion of exactly the margin the probe exists to guarantee, so the probe now runs over the emitted `desktop/` tier.
It costs one extra decode pass and removes the entire error term: the numbers describe the bytes the browser downloads.
Worst under-report drops from 12 to 1.

The mobile tier is not probed separately.
It is the same picture at half the resolution and downscaling averages, so its peaks are lower than the ones certified here.

## 4. The block size is not a free choice

Every candidate slot is 5 cells wide by 2 tall: 400 × 160 in frame pixels, holding beats that render at about 400 × 60.

Sizing it is a genuine trade in both directions.

Too small and the certificate is a lie, because the measured rectangle has to contain every glyph.
Too large and, with a probe that reports maxima, the slot is condemned by whatever bright thing falls in the parts of it nothing covers.

Exhaustively, over every position on the grid, the best slot any beat can get:

| Block | beat 1 | 2 | 3 | 4 | 5 | 6 | Worst |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **5×2** | 42 | 50 | 63 | 79 | 90 | 77 | **6.2:1** |
| 5×3 | 50 | 58 | 71 | 84 | 114 | 154 | 2.5:1 |
| 5×4 | 229 | 249 | 228 | 254 | 255 | 229 | 0.9:1 |
| 6×2 | 50 | 65 | 87 | 119 | 167 | 147 | 2.2:1 |
| 7×2 | 61 | 85 | 115 | 165 | 194 | 190 | 1.6:1 |

5×2 is the only geometry this film certifies at all, and it is not close.
There is exactly one pocket of darkness in this footage large enough to stand in, it is 400 × 160 frame pixels, and it does not negotiate.

So the copy was cut to fit the rectangle, rather than the rectangle being grown to fit the copy.
Every beat is two lines.

## 5. The guarantee is checked, not asserted

Everything above certifies a *rectangle*.
That certificate only transfers to the type if the type is inside the rectangle, and whether it is depends on the viewport, the reader's default font size, the language, and how the line happened to break.
None of those are known when the slot is solved.

At 1024×768 and at 390×844 the last beat wrapped to three lines and pushed 7 and 15 pixels past the block it was certified in.

Since the block cannot be grown, the answer is that the type leaves.
The page measures `scrollHeight` against `clientHeight` after layout and on every resize, and if any beat overflows it withdraws **all** of them to a stacked block below the picture — all, because five beats inside the frame and one underneath it looks like a bug, which is what it would be.
The apparatus rail changes to read `slot outside / type does not fit / placement withdrawn`.

At 320 CSS pixels wide this triggers, and the page is still correct.
A phone is the ordinary case for this, not an edge case: the block is a fixed fraction of the frame, the frame is half as wide, and type has a minimum readable size that does not scale with it.

## 6. Contrast, again, and the tertiary grey

Three greys, all text, all measured against the black they sit on: `#f5f5f7` at 19.0:1, `#a1a1a6` at 8.1:1, `#86868b` at 5.8:1.

The first draft set the tertiary to `rgba(245,245,247,0.30)`, which composites to **2.4:1** and fails AA outright.
It carried the rail note, the scroll cue and the colophon's last line — three pieces of real prose — and it survived a full screenshot pass because unreadable grey on black still looks like restraint.

On a page whose entire subject is measuring contrast rather than judging it, that was the one defect that could not ship.
Hairlines now have their own token, because conflating "faint text" with "faint line" is how it got there.

## 7. The accent is measured, and the first derivation was wrong

The rule is that the hue is measured and the brightness is chosen.
A page cannot let a measured colour set its own luminance when the thing being measured runs from near-black to near-white inside five seconds.

The first version read the top-left corner per frame, on the reasoning that it is where the key light enters.
It produced mud — a run of pinkish tans around `#bc9587` — for two compounding reasons.
That corner is lit *wall*, so it is already a surface colour multiplied by a light colour, and at the bloom it clips to near-neutral `#e6e4ce`, so the brightest moment in the film is also its least chromatic one.
Scaling a blown-out sample back down does not recover the colour that was clipped out of it.

The second version keeps the single most saturated of all 240 plate samples and holds it at a fixed luminance.
That is the lit floor near the end, `#9d7c5a`, giving `#c99170`.
The choice is checkable: the mean chromaticity of every lit pixel in the clip is hue 31° at saturation 0.29, and the floor sample sits at hue 30° at saturation 0.43.
Same colour as the film's overall cast, least diluted instance of it.
Taking the maximum rather than the mean avoids averaging in the matte black bag, which is neutral by construction and drags any mean toward grey.

One derivation, one colour, held for the whole page.
Study 05 varied its accent per frame because its ground varied per frame; this page's ground does not.

## 8. The grade protects the input

`lift` is the sixth profile and the first written to protect an input rather than improve an output.

Every profile before it treats the shadows as the cheapest part of the frame, and `gray`, `color` and `cool` all push contrast and pull brightness down.
Here the shadow is the page's typographic real estate, so a crushed shadow is not a lost detail, it is a corrupted input to the layout: ten frames of clipped black all measure as "safe, put type here" and then the light arrives and they were not.

So: lift the black point slightly, back the contrast *off* rather than adding it, and deband.

No unsharp, unlike every other profile that keeps its colour.
There is almost no fine detail to buy back, and the one hard edge in the frame is the shaft of key light, where a sharpen puts a bright ring on the dark side — which lands in the shadow, which is to say in the type.

## 9. Codec, and the deband paying for itself twice

Measured on frame 82, the widest tonal range in the clip, against a lossless reference:

| Encoding | Bytes | SSIM |
| --- | --- | --- |
| JPEG q6 | 42,356 | 0.9897 |
| JPEG q9 | 36,388 | 0.9877 |
| JPEG q12 | 32,819 | 0.9859 |
| **WebP q68** | **20,902** | **0.9875** |
| WebP q76 | 23,588 | 0.9883 |
| WebP q84 | 32,554 | 0.9899 |

WebP q68 matches JPEG q9's quality for 43% fewer bytes.
Shipped at q82 because this is a gradient hero shot and it is the one place worth spending; the whole desktop tier is still 3.4 MB.

JPEG is genuinely better in the deep shadows — mean absolute error below level 40 is 0.9 against WebP's 1.7 — and it does not matter, because both are under one level of the ramp they sit on, and the banding behaviour, which is what is actually visible in near-black, is the same or slightly better on WebP.

The deband is free and then some.
With `gradfun`: 23,588 bytes and a longest flat run of 126.
Without: 24,352 bytes and 155.
Dithering a gradient before the encoder sees it is smaller than making the encoder reproduce the steps it would rather smooth away.

The codec does not corrupt the layout input: the probe drifts by at most 3 levels between lossless and WebP q76, against a decision threshold with tens of levels of headroom.
And since the probe now runs on the encoded frames, that drift is not in the loop at all.

## 10. The renderer does nothing

`draw.js` is forty lines and calls `drawImage`.

That is the finding rather than an omission.
Every earlier renderer in this set was, in the end, doing damage control for a placement decision made by eye.
Move the decision, and the shader has nothing to fix.

The consequence is worth stating: this is the first proof in the set with no WebGL path and therefore no WebGL fallback to get wrong.
No context to lose, no shader to fail to compile, no uniform to leave stale.
On a machine with a blocklisted GPU it renders identically rather than nearly.

## 11. Verification

Chromium, WebKit and Firefox, all driven programmatically.
The first five studies were Chromium only, and the set's standing "not done" list has said so since study 02.

| Check | Result |
| --- | --- |
| Frames reachable across the flight | 120 / 120 |
| Longest frozen run | 0.8% of scroll |
| Frame time during a full-length flick | p50 8.3ms, p99 9.3ms, max 9.4ms |
| Frames over 32ms | 0 of 291 |
| JS heap after the sequence loads | 9.5 MB |
| Frame bytes transferred | 3.15 MB |
| Horizontal overflow | 0 at 1440, 1280, 1024, 900, 768, 430, 390 and 320 |
| Glyphs inside their certified block | 6 / 6 at every width; withdraws at 320 |
| **Beat contrast, against decoded pixels** | **6.2:1 to 13.1:1, all six clear AA** |
| Probe against brute-force per-cell max | under-reports by at most 1 in 255 |
| Page errors | 0 in every configuration and engine |
| Mobile tier | requests `mobile` only, zero desktop frames |
| Reduced motion | tracks instantly, no smoothing |
| Every frame request blocked | falls to `is-flat`, all six beats readable |
| WebKit | scrubs, solves, accent applied, no overflow |
| Firefox | scrubs, solves, accent applied, no overflow |

The pixel-level contrast check is the one that matters and it is new to the set.
Certifying against the probe would have confirmed the bug rather than found it, because the probe was the thing that was wrong.
An instrument cannot validate itself.

## 12. The comment bug, twice, and the check for it

Study 05 lost a JavaScript module to an orphaned block-comment terminator left behind by an edit.
Study 06 lost `.mark__tag` to the same thing.

In JavaScript it is a syntax error and the module fails loudly.
In CSS the parser discards until it finds a brace, silently eating the next rule, and the page renders looking nearly right — a missing background is not obviously a missing background.

`tools/check-comments.mjs` is thirty lines and catches exactly that, across all 29 source files in the repository.
Adding a full lint toolchain to a repo of six static pages to catch one recurring mistake is the wrong trade; this is the right size.

Its first run flagged six false positives, all of them `* { box-sizing: border-box }`.

## 13. Not done

- **Still nobody has scrolled any of this with a real trackpad.** Every measurement here is programmatic, and this is the gap study 04 shipped a defect through.
- **The three engines were tested headless.** Real Safari and real Firefox on real hardware are not the same thing as their automation builds.
- **The `<img>` fallback path has still never been exercised** in any study in the set.
- **No JPEG fallback tier.** WebP is universally supported since 2020 and the manifest carries the extension, so it is a re-run of the extractor, but nothing degrades if a browser cannot decode it.
- **The probe is BT.601 luma, not WCAG relative luminance.** They differ on saturated colour; 601 over-weights red, so the one warm thing in this film measures brighter than it is. Safe direction, still an approximation.
- **A cell can over-report by up to 79 levels** where the dilation window overruns the grid edge, so the solver occasionally refuses a slot that would have been fine.
- **The corner sampling that feeds the accent is not robust in general.** A frame with content in its corners reports that content as its light.
- **The withdrawn-placement layout is untested below 320 CSS pixels** and has no story for a reader who has zoomed text to 200%, which would trigger it at any width.
- **`prefers-reduced-data` is unhonoured**, as in every study.
