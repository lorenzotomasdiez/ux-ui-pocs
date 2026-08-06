# Scroll-scrubbed frame sequences

A set of proofs exploring the scroll-driven "AI video landing page" technique, built with no dependencies, no framework and no build step.

Proofs 01 to 03 run on footage synthesised locally with ffmpeg, so nothing was generated to make them.
Proofs 04 and 05 run on real third-party clips, which is why their frames are not in the repository.
Swapping footage changes nothing but the contents of `build/`.

## The proofs

| | Proof | Idea | Payload |
| --- | --- | --- | --- |
| 01 | [poc-01-dither](poc-01-dither/) | 1-bit Bayer dither, cold grey engraving, dark page | 11 MB / 2.2 MB |
| 02 | [poc-02-halftone](poc-02-halftone/) | Four-colour CMYK halftone, warm print, light page | 7.3 MB / 2.1 MB |
| 03 | [poc-03-warp](poc-03-warp/) | Scroll **velocity** warps the image; fixed backdrop, normal flow | 6.1 MB / 1.8 MB |
| 04 | [poc-04-launch](poc-04-launch/) | The technique in service of a launch page: non-destructive, with a funnel | 5.7 MB / 2.1 MB |
| 05 | [poc-05-teardown](poc-05-teardown/) | The footage is a finished ad. The page reads it instead of narrating over it | 6.0 MB / 2.4 MB |

Proofs 01 and 02 share an engine and differ only in surface, which is the point of having two: the runtime never knew what it was drawing.

Proof 03 exists because that was starting to look like one idea in two coats of paint.
It changes the input (velocity, which no frame sequence can encode) and the page architecture (no spacer, no pinning), not just the pixels.

Proof 04 exists because the first three are demonstrations and none of them has to sell anything.
It is the only one where the image is evidence rather than decoration, and that single change makes the treatment non-destructive, moves the flight into a section, and puts a funnel underneath the whole thing.

Proof 05 exists because all four of those were handed raw footage, which means the page always got to decide what the footage meant.
It was handed a finished advertisement instead: written, art directed, typeset, cut, and ending on its own call to action.
There is nothing left to add, so the page stops narrating and starts reading, and that inverts the layout, empties the grade, and changes the codec.

| | 01 | 02 | 03 | 04 | 05 |
| --- | --- | --- | --- | --- | --- |
| Inputs | Position | Position | Position and velocity | Position | Position |
| Footage is | Raw | Raw | Raw | Raw | Finished |
| Image is | Decoration | Decoration | Decoration | Evidence | Somebody's work |
| Treatment | Destructive | Destructive | Destructive | Non-destructive | None |
| Fit | Cover | Cover | Cover | Cover | Contain |
| Layout | Pinned spacer | Pinned spacer | Fixed backdrop | Flight is one section | Flight is a shared asset |
| Copy | Positioned beats | Positioned beats | Ordinary sections | Beats plus a real page | Beside the frame, never on it |
| Pacing | Table with holds | Table with holds | None, by design | None, linear | None, linear |
| Legibility device | Soft shadow pool | Hard paper panel | Frosted blurred plate | The treatment itself | None needed |
| Typeface class | Serif | Grotesk | Mono | System UI | Display serif + mono |
| Codec | JPEG | JPEG | JPEG | JPEG | WebP |
| Opens on | Loader | Loader | Loader | The proposition | The argument |
| Has a CTA | no | no | no | yes | one, registered onto a drawn one |

## What is in the repo

Proofs 01 to 03 include their frames and run straight from a clone.

Two things are deliberately absent:

- **`build/`**, about 100 MB of source mp4. Every synthetic clip is reproducible with `tools/make-placeholder.sh`.
- **`poc-04-launch/frames/`** and **`poc-05-teardown/frames/`**. Those two were built against real third-party clips, a Kling promo and a Notion advertisement, neither of which is ours to redistribute. Their code, notes and copy are all here; supply your own footage to run them. See [04](poc-04-launch/README.md) and [05](poc-05-teardown/README.md).

Both degrade to stacked copy when their frames are missing, so they are readable on a fresh clone rather than broken.

## Run them

```sh
python3 -m http.server 8765
open http://localhost:8765/poc-01-dither/
open http://localhost:8765/poc-02-halftone/
open http://localhost:8765/poc-03-warp/
open http://localhost:8765/poc-04-launch/    # needs footage, see above
open http://localhost:8765/poc-05-teardown/  # needs footage, see above
```

A server is required.
The runtime fetches `frames/manifest.json`, which `file://` blocks.

## Shared pipeline

`build/` is not in the repo, so regenerate the sources before re-running any of this.

```sh
# Synthesise placeholder footage
./tools/make-placeholder.sh -o build/source.mp4 -t 6

# Any video in, two resolution tiers plus a manifest out
./tools/extract-frames.sh -i build/source.mp4 -o poc-01-dither/frames -p gray
./tools/extract-frames.sh -i build/source-color.mp4 -o poc-02-halftone/frames -p color -W 768 -H 432 -q 16
./tools/extract-frames.sh -i build/source-drift.mp4 -o poc-03-warp/frames  -p cool
./tools/extract-frames.sh -i build/your-clip.mp4     -o poc-04-launch/frames -p product -W 1280 -H 720 -q 13
./tools/extract-frames.sh -i build/your-ad.mp4       -o poc-05-teardown/frames -p flat -c webp -n 220 -W 1120 -H 700 -q 74
```

Grade profiles: `gray`, `color` (warm tritone), `cool` (blue ramp), `product` (non-destructive), `flat` (nothing at all).

They form a retreat, which is the shape of the whole set in one flag.
The first three remap luminance through curves and discard the source's own colour, because in those proofs destroying the image is the effect.
`product` only does what a colourist would do to a hero shot, because proof 04's image has to survive being treated.
`flat` applies nothing, because proof 05's image is somebody's finished work and there is no grade that improves it and none that is not a falsification.

Codec is `-c jpg` by default and `-c webp` where it earns it, which is screen recordings.
See [proof 05's notes](poc-05-teardown/docs/NOTES.md#7-webp-and-the-first-codec-change-in-the-set) for the measurement.
The extractor also samples every frame's own background colour into the manifest; only proof 05 reads it.

`extract-frames.sh` does not care where the video came from.
Point it at a Seedance clip, a stock download, or a phone recording and nothing downstream changes.
Run either script with no arguments for the full flag list.

```
/
├── tools/               shared pipeline
├── build/               source footage
├── poc-01-dither/       proof 01 + its own docs
├── poc-02-halftone/     proof 02 + its own docs
├── poc-03-warp/         proof 03 + its own docs
├── poc-04-launch/       proof 04 + its own docs
└── poc-05-teardown/     proof 05 + its own docs
```

## The technique, in three lines

```
progress = (scrollY - stageTop) / (stageHeight - viewportHeight)
frame    = pacing(progress) * (frameCount - 1)
render(frames[round(frame)])
```

A `position: sticky` canvas is pinned inside a tall spacer.
Scroll offset over that spacer gives a number between zero and one, and that number picks a frame.

That is proofs 01 and 02.
Proof 03 keeps the middle line and replaces the first: the canvas is `position: fixed` and progress comes from the whole document rather than from a spacer.
Proof 04 goes back to the pinned spacer, but scopes it to one section of an otherwise ordinary page, which is what the technique looks like when it has to share a document with a pricing table.
Proof 05 keeps that spacer and promotes the frames out of it: the sequence becomes a document-level asset that the scrubber, a seven-up segment map and a registered figure all draw from.

Frames are individual JPEGs rather than a `<video>` element because browsers cannot seek video reliably enough to scrub it, iOS Safari worst of all.
This is the same approach Apple has used on product pages for years.
The AI tooling in the original write-ups produces only the source clip; it has nothing to do with the runtime.

Full background, sources and provenance: [poc-01-dither/docs/RESEARCH.md](poc-01-dither/docs/RESEARCH.md).

## What each proof is actually for

**Proof 01** establishes the engine and the payload budget.
Its lesson is that payload, not code, is the constraint: a naive extraction came to 29 MB before resolution tiering brought it to 11 MB.
See [its build log](poc-01-dither/docs/BUILD-LOG.md).

**Proof 02** tests whether the engine is genuinely surface-agnostic, and answers yes.
It also inverts the legibility problem: proof 01 puts light type on a dark image, proof 02 puts dark type on a light one, and the two need opposite solutions.
See [its notes](poc-02-halftone/docs/NOTES.md).

**Proof 03** adds an input the footage cannot contain and drops the pinned-spacer architecture entirely.
Its lesson is that resolution predicts nothing about payload: three proofs, three payloads, and the largest file is the one at the lowest colour depth.
See [its notes](poc-03-warp/docs/NOTES.md).

**Proof 04** asks what the technique looks like when the page has to sell something.
Its lesson is that the answer is mostly subtraction: the treatment stops destroying the image, the flight stops being the page, the loader in front of the proposition has to go, and the pacing table goes with it.
See [its notes](poc-04-launch/docs/NOTES.md).

**Proof 05** asks what happens when the footage was already finished by somebody else.
Its lesson is that the overlap was optional all along: draw the frame `contain` instead of `cover`, put the copy in the margin that leaves, and four studies' worth of shadow pools and frosted plates turn out to have been solving a problem the layout created.
It also breaks two of the set's defaults with measurements rather than opinions, the codec and the grade.
See [its notes](poc-05-teardown/docs/NOTES.md).

### Rules the set keeps rediscovering

**Darkening everything is not the same as increasing contrast.**
Proof 01 hit this with light type on a dark engraving and proof 03 hit the identical failure in a cool palette 200 lines of shader away, both fixed by capping the image's luminance below the type colour.
Proof 04 sharpened it: a cap that applies to the whole frame moves the type's background and the evidence by the same factor, so the ratio between them does not change and the page just gets dim.
Proof 05 hit it a fourth time in a fourth disguise, having tried to run a vertical gradient behind a column of prose.
Darken only what is behind the type, tuned against the worst ground the type will ever sit on rather than the intended one.

**Entropy predicts payload. Resolution and colour depth do not.**
Five proofs, five payloads, and the heaviest is the lowest-resolution grayscale one while the lightest is one of the largest full-colour ones.
The same shot list came to 8.2 MB as synthetic fractal noise and 5.7 MB as real footage at identical dimensions.
Proof 05 carries 22% more frames than any other and lands mid-table, because most of what it carries is one flat off-white.
Measure the actual clip, and never benchmark against a synthetic stand-in.

**If the image is evidence, do not destroy it and do not stop it.**
Proofs 01 to 03 do both freely, correctly, because their footage is decoration.
Proof 04 kept the holds out of habit and produced a flight where 83% of the scroll was frozen and 141 of 180 frames were unreachable.
A hold does not just pause the picture, it pauses whatever the picture was demonstrating.

**Nothing load-bearing can sit downstream of the effect.**
Proof 04 is the only one where that matters, because it is the only one with something to lose, but it is the general rule: the funnel runs before the flight and outside its `try`, so a page that fails to render its own centrepiece is still a page.

**Look at the frames. Do not look at the video.**
Proof 05 declared its background colour from watching the clip and shipped a white rectangle on an off-white page through several rounds of screenshots, because that film uses two backgrounds and swaps between them in a single frame.
It also nearly missed a 37% payload win by averaging a codec comparison across a sequence that is four fifths flat colour.
Anything the runtime needs to know about the footage should be sampled by the extractor and written into the manifest, not transcribed by hand into a second place where it can drift.

## Status

All five verified in Chromium: frame range reaches both ends of the sequence, phones request zero desktop frames, reduced motion renders unclipped and fully inert, no page errors, no horizontal overflow.

Proofs 04 and 05 additionally survive WebGL being unavailable and every frame request being blocked, degrading to stacked copy rather than to a black canvas.
Proof 05 is measured against the frozen-flight defect proof 04 shipped: 220 of 220 frames reachable, longest frozen run 0.5% of scroll, p99 frame time 10.3ms, zero frames over 32ms.

None tested in Safari or Firefox, and none has ever been scrolled with a real trackpad, which is the gap proof 04's worst defect came through.
The `<img>` fallback path has never been exercised in any proof.
The 2D-canvas fallback is exercised in proofs 04 and 05; proof 03's loses the most and has never been run.

Proofs 04 and 05 are built on real third-party footage that is not in this repo, a Kling promo and a Notion advertisement.
Their measurements above were taken against those clips.
See [04](poc-04-launch/README.md) and [05](poc-05-teardown/README.md).
