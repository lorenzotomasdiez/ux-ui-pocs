# Study 05 - Notes

Working notes, in the order the decisions were forced.

## 0. What the material changed

The brief for the first four studies was the same each time: here is some footage, make a page out of it.
The footage never meant anything until the page said what it meant.

This one arrived as a finished 45-second advertisement.
A logo bumper, three headlines set in the brand's own typeface, a silent product demonstration, a closing tagline, and a rendered button with a rendered cursor clicking it.

It is already the page.
Everything below follows from taking that seriously rather than treating it as raw material with a logo in the corner.

The first sketch put the study's headline over the frame, the way every earlier study does, and it was immediately obvious that the film already had a headline there in a different typeface saying something else.
Two voices, same rectangle, neither readable.
There is no shadow pool that fixes that, because the problem is not contrast.

## 1. The layout inverted, and it fell out of one word

`contain`, not `cover`.

Every study before this crops freely, because generated footage has no edges that mean anything.
This film has a headline set flush left at 6% of frame width and a signature at the bottom.
Cropping it is editing it.

`contain` leaves a margin, and once the margin exists there is somewhere for the page to live that is not on top of the picture.
Two columns, a hairline rule between them, and nothing crosses it in either direction.

This is the only study in the set with no legibility device.
Not a better one.
None.
There is no type over any image, so there is nothing to make legible, and four studies of shadow pools and frosted plates turn out to have been solving a problem created by insisting on the overlap.

## 2. The yielding rule

The margin has two voices and they never speak at once.

While the film is delivering one of its four headlines, the margin carries the apparatus and a quotation of that headline, set small in mono.
The study's own prose appears only in the joins between segments and in the one long stretch where the product is on screen with nothing written over it.

Both halves come from the `SEGMENTS` table.
`speaks` is the only editorial judgement in it, and the mechanical guard in `syncApparatus` hides the quote whenever a note is live, so a future edit that overlaps the two ranges degrades to one voice rather than to both.

Study 04's copy is on screen at all times except during a cut.
This is the exact inverse, and it is the honest one when the footage was authored by somebody else.

## 3. There are no cuts

Study 04's clip had three hard cuts and its whole beat system was built on a cut being instantaneous, so a beat could be timed to end exactly where one landed.

This film has none.
At an ffmpeg scene threshold of 0.10 the detector reports zero events across all 45 seconds.
At 0.03 it reports thirteen, and every one of them is a dissolve or a push several frames wide.

That is what a professionally cut commercial looks like, and it means boundaries have width.
A note ending on the nose of one lands in the middle of a dissolve rather than at a chapter break, so every range in the markup is deliberately inset from the measured boundary.

## 4. The page's background is read out of the film

This is the mechanism the study is actually about, and it took three versions.

**Version one: a declared colour.**
The film sits on `#f6f6f4`, so the page does too, and the picture has no visible edge.
That worked and looked like nothing, which is correct.

**Version two: a hand-authored ramp.**
At 0.78 the film drops to full-bleed near-black for its closing line and comes back for the button.
Left alone that is a dark rectangle flashing inside a lit page.
So: hold off-white, ramp to ink at 0.755, hold, ramp back at 0.898.

It looked right and it was wrong twice.

**Wrong across the clip.** The film's background is not one colour.
Six of its seven segments sit on `#f6f6f4` and the illustrated one sits on pure `#ffffff`, switching in a single frame.
No amount of looking at a mid-shot reveals that; it came out of sampling the extracted frames.
Version two rendered that segment as a white rectangle on an off-white page, and it had been shipping that way through several screenshots before anyone measured it.

**Wrong within a frame.** The closing passage is not a flat near-black, it is a gradient.
No single colour matches a gradient: the band above the frame came out lighter than the frame's top edge and the band below came out darker than its bottom, which put two horizontal seams across the one passage the whole mechanism exists to make seamless.

**Version three: measure it.**
The extractor samples every frame's background at its top-left and bottom-left corners and writes both lists into the manifest.
The page paints itself those colours.
The dark passage is not a declared event any more; it is what the film happens to be doing at frame 174, and the page is doing it too.

A hand-authored ramp is a transcription of the footage kept in a second place, and it is guaranteed to drift the moment the clip is re-cut.

Two details make version three hold up.

The ground is **smoothed** and the frame's plate is not, because the film cuts to white in a single frame and a whole document flicking white for a sixtieth of a second is a fault rather than an effect.
The page arrives about a fifth of a second late, which reads as a room responding to a screen.

That lag would open a visible seam at every transition, so the shader closes it: pixels near the frame's own plate are pulled onto the page's current ground.
The substitution does nothing at all in the steady state and everything during the half second either side of a change.
The two mechanisms only make sense together.

## 5. Two seams, and what fixed each

**The letterbox bands.** Filled flat, they cannot follow a gradient.
Filled by continuing the frame's outermost row, they follow anything.
That is exactly right for a gradient, exactly right for a flat plate, and needs no assumption about what the background is.

It does invent pixels beside the artwork, which is worth saying plainly.
It never alters a pixel of the artwork, and continuing what the edge is already doing is a smaller invention than approximating it with a flat colour, but it is an invention.
It also assumes the artwork does not run into the letterbox edge, which is true of this film and not of footage in general.

**The commentary column.** Carrying the same two-stop ramp through the margin was the obvious next step and it is wrong.
A column running from `#181818` to `#010101` has no single type colour that works at both ends, and the top of that column is where the reading is.

So the column takes the flat mean and the two meet along the hairline rule that was already the strongest statement in the layout.
A colour step across a rule reads as a boundary the page meant.
A gradient the type cannot survive reads as a bug.

This is the set's oldest lesson arriving for the fourth time, in its fourth disguise.

## 6. Contrast, solved rather than guessed

Three separate contrast decisions, and the first two guesses were both wrong by enough to matter.

**Where the type flips.** The two type colours are the film's own, `#f6f6f4` at L = 0.940 and `#202020` at L = 0.0144.
Contrast against a ground of luminance x is 0.99/(x+0.05) for the light one and (x+0.05)/0.0644 for the dark one.
Setting them equal gives x = 0.2026, and the worst case anywhere on the page is the 4.4:1 at that exact crossing.
The guessed midpoint of 0.45 put the flip far enough out that a ground around `#6e6f70` took dark type at 3.2:1 when light type was available at 4.8:1.

This also needs **proper** relative luminance, sRGB linearised.
The cheap weighted average of the gamma-encoded channels is close enough for most purposes and not for a decision that is itself about contrast.

**The accent.** The film's vermilion is `#ff5425`, and on the film's own off-white that is 2.96:1.
Every place this page wants the accent is small uppercase mono, which is the worst case for contrast and the one WCAG is strictest about.
Deepening it to `#cc3208` keeps the hue, reads as the same colour beside the frames it came from, and lands at 4.82:1.
On the dark ground the measured value is already right at 5.08:1.
So the accent is the source colour where the page is dark and a deepened version of it everywhere else, which is what a printer would do with one ink on two papers.

**The accent is dropped when it cannot work.**
Two states are enough for the type colour, because one of black or white always clears 4.4:1 on any ground.
They are not enough for a hue.
Halfway through the dissolve into the dark passage the ground sits around `#6e6f70`, and no orange in that family clears 3:1 there.
So when the ground cannot carry the accent, the accent becomes the type colour, and the running label loses its colour for the half second the dissolve lasts.
Losing a hue is not a defect; showing an unreadable one is.

## 7. WebP, and the first codec change in the set

Studies 01 to 04 ship JPEG on the reasonable grounds that the two formats land within a few percent of each other on photographic material.
This film is not photographic.

| Encoding | Bytes | SSIM |
| --- | --- | --- |
| JPEG q8 | 62,169 | 0.9929 |
| JPEG q11 | 53,523 | 0.9905 |
| JPEG q13 | 49,144 | 0.9888 |
| **WebP q70** | **39,332** | **0.9954** |
| WebP q78 | 44,160 | 0.9963 |
| WebP q85 | 52,274 | 0.9973 |

One 1120x700 frame of the screen recording, against a lossless reference.

WebP wins by 37% at higher quality, and the SSIM understates it: the metric spreads the error over a frame that is four fifths flat plate while the damage is concentrated in the 11px body copy.
DCT blocks have nothing useful to say about hard-edged text.

An early measurement nearly buried this. Summed across 40 frames sampled evenly through the clip, the two codecs came to the same 1.2 MB, because most of this film is a flat colour that both formats compress to nothing.
The difference only appears on the frames that matter.
Averages over a sequence are the wrong instrument for a question about one kind of content within it.

## 8. Payload

| Study | Tier | Frames | Codec | Desktop | Mobile |
| --- | --- | --- | --- | --- | --- |
| 01 dither | 960x540 | 180 | JPEG | 11 MB | 2.2 MB |
| 02 halftone | 768x432 | 180 | JPEG | 7.3 MB | 2.1 MB |
| 03 warp | 960x540 | 180 | JPEG | 6.1 MB | 1.8 MB |
| 04 launch | 1280x720 | 180 | JPEG | 5.7 MB | 2.1 MB |
| 05 teardown | 1120x700 | 220 | WebP | 6.0 MB | 2.4 MB |

The set's rule holds again.
Entropy predicts payload; resolution and colour depth do not.
This study carries 22% more frames than any other and still lands mid-table, because most of what it carries is one flat off-white.

## 9. The layout bug that only appeared on a phone

The worst defect in the proof, and it was invisible on a desktop.

The frame box filled its grid cell, which on a 1440x900 window puts the letterbox at about 15% of the canvas and looks like the page continuing.
On a 390x844 phone the same rule leaves bands three quarters as tall as the picture itself, and the renderer fills them by continuing the frame's outermost row.
One row of pixels smeared over most of the screen.

The fix is that the frame takes its own aspect ratio by default and only fills its cell when the cell is close enough in shape for the bands to stay small, at 3/2 and wider.
The portrait layout wants that anyway: a phone should spend its height on the argument, not on the letterbox.

The general lesson is that edge extension has a working range and the range is a property of the layout, not of the renderer.

## 10. Verification

Chromium only, driven programmatically.

| Check | Result |
| --- | --- |
| Frames reachable across the flight | 220 / 220 |
| Longest frozen run | 0.5% of scroll, which is sampling noise |
| Frame time during a full-length flick | p50 8.3ms, p99 10.3ms, max 12.2ms |
| Frames over 32ms | 0 of 262 |
| JS heap after the sequence loads | 2 MB |
| Horizontal overflow | 0 at 1440 and at 390 |
| Page errors | 0 in every configuration |
| Mobile tier | requests `mobile` only, zero desktop frames |
| Reduced motion | tracks instantly, no smoothing |
| WebGL unavailable | 2D fallback renders, contain and edge extension intact |
| Every frame request blocked | falls to `is-flat`, all six notes readable, no black canvas |
| Registered control | within one pixel of the drawn button at 1120 wide, takes focus |

The frozen-frame check is here because study 04 shipped that defect and it took a user to find it.
It is now the first thing measured rather than the last.

## 11. Not done

- **Nobody has scrolled this with a real trackpad.** Same gap study 04 shipped a defect through. Everything above is programmatic.
- **Safari and Firefox untested.** The set has never tested either.
- **The `<img>` fallback path has still never been exercised** in any study.
- **No WebP fallback.** Universally supported since 2020, and the manifest carries the extension so a JPEG tier is a re-run of the extractor, but nothing degrades if a browser cannot decode it.
- **The corner sampling is not robust in general.** A frame with content in its top-left or bottom-left corner reports that content as its background. True of most footage, guaranteed for none.
- **Edge extension smears** if the artwork runs into the letterbox edge. This film does not.
- **`prefers-reduced-data` is unhonoured**, as in every study.
- **The long note is truncated to its first paragraph on narrow screens.** It reads whole in the flat fallback and in the repository, but a phone reader loses the study's central argument.
- **Reduced motion parks the scrub on whatever frame the scroll position names**, which is right, but the transitions between notes are still instant rather than considered.
