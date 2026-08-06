# Scroll-scrubbed frame sequences

A set of proofs exploring the scroll-driven "AI video landing page" technique, built with no dependencies, no framework and no build step.

Proofs 01 to 03 run on footage synthesised locally with ffmpeg, so nothing was generated to make them.
Proof 04 runs on a real clip, which is third-party placeholder material and is why that one proof must stay local.
Swapping footage changes nothing but the contents of `build/`.

## The proofs

| | Proof | Idea | Payload |
| --- | --- | --- | --- |
| 01 | [poc-01-dither](poc-01-dither/) | 1-bit Bayer dither, cold grey engraving, dark page | 11 MB / 2.2 MB |
| 02 | [poc-02-halftone](poc-02-halftone/) | Four-colour CMYK halftone, warm print, light page | 7.3 MB / 2.1 MB |
| 03 | [poc-03-warp](poc-03-warp/) | Scroll **velocity** warps the image; fixed backdrop, normal flow | 6.1 MB / 1.8 MB |
| 04 | [poc-04-launch](poc-04-launch/) | The technique in service of a launch page: non-destructive, with a funnel | 5.7 MB / 2.1 MB |

Proofs 01 and 02 share an engine and differ only in surface, which is the point of having two: the runtime never knew what it was drawing.

Proof 03 exists because that was starting to look like one idea in two coats of paint.
It changes the input (velocity, which no frame sequence can encode) and the page architecture (no spacer, no pinning), not just the pixels.

Proof 04 exists because the first three are demonstrations and none of them has to sell anything.
It is the only one where the image is evidence rather than decoration, and that single change makes the treatment non-destructive, moves the flight into a section, and puts a funnel underneath the whole thing.

| | 01 | 02 | 03 | 04 |
| --- | --- | --- | --- | --- |
| Inputs | Position | Position | Position and velocity | Position |
| Image is | Decoration | Decoration | Decoration | Evidence |
| Treatment | Destructive | Destructive | Destructive | Non-destructive |
| Layout | Pinned spacer | Pinned spacer | Fixed backdrop | Flight is one section |
| Copy | Positioned beats | Positioned beats | Ordinary sections | Beats plus a real page |
| Pacing | Table with holds | Table with holds | None, by design | None, linear |
| Legibility device | Soft shadow pool | Hard paper panel | Frosted blurred plate | The treatment itself |
| Typeface class | Serif | Grotesk | Mono | System UI |
| Opens on | Loader | Loader | Loader | The proposition |
| Has a CTA | no | no | no | yes |

## What is in the repo

Proofs 01 to 03 include their frames and run straight from a clone.

Two things are deliberately absent:

- **`build/`**, about 100 MB of source mp4. Every synthetic clip is reproducible with `tools/make-placeholder.sh`.
- **`poc-04-launch/frames/`**. That proof was built against a promotional clip for Kling, a real and unrelated AI video product, which is not ours to redistribute. Its code, its notes and its copy are all here; supply your own footage to run it. See [its README](poc-04-launch/README.md).

Proof 04 degrades to stacked copy when its frames are missing, so it is readable on a fresh clone rather than broken.

## Run them

```sh
python3 -m http.server 8765
open http://localhost:8765/poc-01-dither/
open http://localhost:8765/poc-02-halftone/
open http://localhost:8765/poc-03-warp/
open http://localhost:8765/poc-04-launch/   # needs footage, see above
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
```

Grade profiles: `gray`, `color` (warm tritone), `cool` (blue ramp), `product` (non-destructive).

`product` is the odd one out and deliberately so.
The first three remap luminance through curves and discard the source's own colour, because in those proofs destroying the image is the effect.
`product` only does what a colourist would do to a hero shot, because proof 04's image has to survive being treated.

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
└── poc-04-launch/       proof 04 + its own docs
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

### Three rules the set keeps rediscovering

**Darkening everything is not the same as increasing contrast.**
Proof 01 hit this with light type on a dark engraving and proof 03 hit the identical failure in a cool palette 200 lines of shader away, both fixed by capping the image's luminance below the type colour.
Proof 04 sharpened it: a cap that applies to the whole frame moves the type's background and the evidence by the same factor, so the ratio between them does not change and the page just gets dim.
Darken only what is behind the type, tuned against the brightest frame in the sequence rather than the average one.

**Entropy predicts payload. Resolution and colour depth do not.**
Four proofs, four payloads, and the heaviest is the lowest-resolution grayscale one while the lightest is the largest full-colour one.
The same shot list came to 8.2 MB as synthetic fractal noise and 5.7 MB as real footage at identical dimensions.
Measure the actual clip, and never benchmark against a synthetic stand-in.

**If the image is evidence, do not destroy it and do not stop it.**
Proofs 01 to 03 do both freely, correctly, because their footage is decoration.
Proof 04 kept the holds out of habit and produced a flight where 83% of the scroll was frozen and 141 of 180 frames were unreachable.
A hold does not just pause the picture, it pauses whatever the picture was demonstrating.

**Nothing load-bearing can sit downstream of the effect.**
Proof 04 is the only one where that matters, because it is the only one with something to lose, but it is the general rule: the funnel runs before the flight and outside its `try`, so a page that fails to render its own centrepiece is still a page.

## Status

All four verified in Chromium: frame range hits `001 / 180` at both ends, phones request zero desktop frames, reduced motion renders unclipped and fully inert, no console errors, no horizontal overflow.
Proof 04 additionally survives WebGL being unavailable and every frame request being blocked, with its proposition, pricing and instrumentation intact.

None tested in Safari or Firefox.
The `<img>` fallback path has never been exercised in any proof.
The 2D-canvas fallback is exercised only in proof 04; proof 03's loses the most and has never been run.

Proof 04 is the only one built on real footage, and that footage is third-party placeholder material that is not in this repo.
Its measurements above were taken against that clip. See [its README](poc-04-launch/README.md).
