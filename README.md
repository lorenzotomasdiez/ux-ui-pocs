# Scroll-scrubbed frame sequences

A set of proofs exploring the scroll-driven "AI video landing page" technique, built with no dependencies, no framework and no build step.

Proofs 01 to 03 run on footage synthesised locally with ffmpeg, so nothing was generated to make them.
Proofs 04, 05 and 06 run on real third-party clips, which is why their frames are not in the repository.
Proofs 07 and 08 run on clips generated for them, and ship their frames.
Swapping footage changes nothing but the contents of `build/`.

## The proofs

| | Proof | Idea | Payload |
| --- | --- | --- | --- |
| 01 | [poc-01-dither](poc-01-dither/) | 1-bit Bayer dither, cold grey engraving, dark page | 11 MB / 2.2 MB |
| 02 | [poc-02-halftone](poc-02-halftone/) | Four-colour CMYK halftone, warm print, light page | 7.3 MB / 2.1 MB |
| 03 | [poc-03-warp](poc-03-warp/) | Scroll **velocity** warps the image; fixed backdrop, normal flow | 6.1 MB / 1.8 MB |
| 04 | [poc-04-launch](poc-04-launch/) | The technique in service of a launch page: non-destructive, with a funnel | 5.7 MB / 2.1 MB |
| 05 | [poc-05-teardown](poc-05-teardown/) | The footage is a finished ad. The page reads it instead of narrating over it | 6.0 MB / 2.4 MB |
| 06 | [poc-06-roast](poc-06-roast/) | The type is placed by measuring the film's light, not by composing against a still | 3.4 MB / 1.3 MB |
| 07 | [poc-07-allstar](poc-07-allstar/) | A real commercial page. One canvas carries three acts, and the labels are placed by measuring the food | 4.9 MB / 1.6 MB |
| 08 | [poc-08-supper](poc-08-supper/) | The same page on footage with the lights on. Both of 07's measurements break; the scrim is measured instead | 5.1 MB / 2.3 MB |

Proofs 01 and 02 share an engine and differ only in surface, which is the point of having two: the runtime never knew what it was drawing.

Proof 03 exists because that was starting to look like one idea in two coats of paint.
It changes the input (velocity, which no frame sequence can encode) and the page architecture (no spacer, no pinning), not just the pixels.

Proof 04 exists because the first three are demonstrations and none of them has to sell anything.
It is the only one where the image is evidence rather than decoration, and that single change makes the treatment non-destructive, moves the flight into a section, and puts a funnel underneath the whole thing.

Proof 05 exists because all four of those were handed raw footage, which means the page always got to decide what the footage meant.
It was handed a finished advertisement instead: written, art directed, typeset, cut, and ending on its own call to action.
There is nothing left to add, so the page stops narrating and starts reading, and that inverts the layout, empties the grade, and changes the codec.

Proof 06 exists because the first five all answered the same question the same way and none of them noticed.
Every one of them puts type over a moving image and then adds something so it survives: a shadow pool, a paper panel, a frosted plate, a dimmed surround, and finally proof 05's refusal to overlap at all.
Those are five compositional answers to a measurement problem, so proof 06 measures instead, and the renderer that results does nothing but `drawImage`.

Proof 07 exists because all six of those are arguments wearing a product page as a costume, and an argument gets to decide what its own page has to do.
It is the first with a brand, a menu, three prices and four calls to action, and the first whose job is to make you want the thing rather than to demonstrate something about the thing.
That changes what a measurement is for: 06 measured light to guarantee a contrast ratio, which is correctness, and 07 measures geometry to hang a caption off a piece of food, which is craft - nothing breaks if the caption is forty pixels adrift, it just looks like nobody checked.

Proof 08 exists because the honest question about proof 07 is whether the measurements were doing the work or whether the footage was just easy.
It is the same page pointed at the same subject shot in a restaurant instead of a studio, and both of 07's central mechanisms fail on it: the full-width row probe measures the room rather than the burger, and there is no rectangle anywhere in the frame both large enough for a headline and dark enough for white type.
The first failure is silent - it returns three clean layers in plausible places, one of which is a sheet of paper - and that is the more useful of the two things this proof found.
Porting the layout also turned up a real bug in 07 that was invisible at the width it was designed at.

| | 01 | 02 | 03 | 04 | 05 | 06 | 07 | 08 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inputs | Position | Position | Position and velocity | Position | Position | Position | Position | Position |
| Footage is | Raw | Raw | Raw | Raw | Finished | Raw, and portrait | Raw, and one unbroken take | Raw, and lit |
| Image is | Decoration | Decoration | Decoration | Evidence | Somebody's work | A lighting event | The product | The product, on a busy set |
| Treatment | Destructive | Destructive | Destructive | Non-destructive | None | Protective | Non-destructive | Non-destructive |
| Fit | Cover | Cover | Cover | Cover | Contain | Contain, hard edge | Contain, masked to no edge | Contain, masked to no edge |
| Layout | Pinned spacer | Pinned spacer | Fixed backdrop | Flight is one section | Flight is a shared asset | Pinned spacer, portrait stage | One pin, three acts | One pin, three acts |
| Copy | Positioned beats | Positioned beats | Ordinary sections | Beats plus a real page | Beside the frame, never on it | Beats placed by a solver | Acts cut on frame numbers | Acts cut on frame numbers |
| Pacing | Table with holds | Table with holds | None, by design | None, linear | None, linear | None, linear | None, linear | None, linear |
| Legibility device | Soft shadow pool | Hard paper panel | Frosted blurred plate | The treatment itself | None needed | None; the type moves instead | None; the copy stands where the food is not | A scrim, sized by measurement |
| Renderer | Shader | Shader | Shader | Shader | Shader | `drawImage` | `drawImage` | `drawImage` |
| Typeface class | Serif | Grotesk | Mono | System UI | Display serif + mono | System UI, Apple's setting | System UI, heavy and uppercase | System UI, heavy and uppercase |
| Codec | JPEG | JPEG | JPEG | JPEG | WebP | WebP | WebP | WebP |
| Opens on | Loader | Loader | Loader | The proposition | The argument | The claim | The product | The product |
| Has a CTA | no | no | no | yes | one, registered onto a drawn one | no, and says so | four | four |

## What is in the repo

Proofs 01 to 03 include their frames and run straight from a clone.

Two things are deliberately absent:

- **`build/`**, about 100 MB of source mp4. Every synthetic clip is reproducible with `tools/make-placeholder.sh`.
- **`poc-04-launch/frames/`**, **`poc-05-teardown/frames/`** and **`poc-06-roast/frames/`**. Those three were built against real third-party clips - a Kling promo, a Notion advertisement, and a Kling-generated shot of a stock packaging mockup - none of which is ours to redistribute. Their code, notes and copy are all here; supply your own footage to run them. See [04](poc-04-launch/README.md), [05](poc-05-teardown/README.md) and [06](poc-06-roast/README.md).

All three degrade to stacked copy when their frames are missing, so they are readable on a fresh clone rather than broken.

Proof 07's frames **are** in the repo. Its clip was generated for this study rather than borrowed, so there is nothing to withhold.

## Run them

```sh
python3 -m http.server 8765
open http://localhost:8765/poc-01-dither/
open http://localhost:8765/poc-02-halftone/
open http://localhost:8765/poc-03-warp/
open http://localhost:8765/poc-04-launch/    # needs footage, see above
open http://localhost:8765/poc-05-teardown/  # needs footage, see above
open http://localhost:8765/poc-06-roast/     # needs footage, see above
open http://localhost:8765/poc-07-allstar/
open http://localhost:8765/poc-08-supper/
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
./tools/extract-frames.sh -i build/your-clip.mp4     -o poc-06-roast/frames -p lift -c webp -x 720:1200:0:0 -n 120 -W 720 -H 1200 -q 82
./tools/extract-frames.sh -i build/source-allstar.mp4 -o poc-07-allstar/frames -p product -c webp -n 180 -W 752 -H 416 -q 72 -r 104
./tools/extract-frames.sh -i build/source-supper.mp4  -o poc-08-supper/frames  -p product -c webp -n 168 -W 1024 -H 576 -q 70 -r 104 -R 0.5 -T 0.6:8.4
```

Grade profiles: `gray`, `color` (warm tritone), `cool` (blue ramp), `product` (non-destructive), `flat` (nothing at all), `lift` (protects the shadows).

They form a retreat and then a turn, which is the shape of the whole set in one flag.
The first three remap luminance through curves and discard the source's own colour, because in those proofs destroying the image is the effect.
`product` only does what a colourist would do to a hero shot, because proof 04's image has to survive being treated.
`flat` applies nothing, because proof 05's image is somebody's finished work and there is no grade that improves it and none that is not a falsification.
`lift` is the first that exists to protect an input rather than improve an output: proof 06 reads the shadows to decide where its type can stand, so a crushed shadow is not a lost detail, it is a corrupted input to the layout.

Codec is `-c jpg` by default and `-c webp` where it earns it, which is screen recordings and dark gradients.
See [proof 05's notes](poc-05-teardown/docs/NOTES.md#7-webp-and-the-first-codec-change-in-the-set) and [proof 06's](poc-06-roast/docs/NOTES.md#9-codec-and-the-deband-paying-for-itself-twice) for the measurements.

The extractor also writes three things into the manifest that only some proofs read: every frame's own background colour, which proof 05 uses to erase the picture's edge; a 9-wide grid of peak luminance, which proof 06 uses to place its type and proof 08 uses to size its scrim; and, behind `-r`, a fine row probe of mean luminance, which proofs 07 and 08 use to find the layers of a burger.
The last two are deliberately different reductions of the same pixels - a maximum for "can white type stand here", a mean for "how much subject is on this band" - and swapping them breaks both callers.
`-R` narrows the row probe to a centred core of the frame, which proof 08 needs because its background is lit and a full-width mean measures the room.
`-x` takes an optional source crop, applied before everything else, which is how proof 06 removes its generator's watermark.
`-T` trims the source, which is how proof 08 discards the twelve frames its generator spent opening from a letterbox.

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
├── poc-05-teardown/     proof 05 + its own docs
├── poc-06-roast/        proof 06 + its own docs
├── poc-07-allstar/      proof 07 + its own docs
└── poc-08-supper/       proof 08 + its own docs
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
Proof 06 keeps all three lines unchanged and moves the interesting part somewhere else entirely: into where the type goes, which is solved from a measurement of the footage rather than composed.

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

**Proof 06** asks why every proof before it needed a legibility device at all.
Its lesson is that they did not: a frame has dark parts, and if the extractor measures where they are the page can simply put the words there.
The type moves once across five seconds, when the lamp climbs high enough that the top of the frame stops being dark, and the renderer that results is forty lines of `drawImage` with no shader and no WebGL fallback.
It is also the first proof in the set tested in WebKit and Firefox.
See [its notes](poc-06-roast/docs/NOTES.md).

### Rules the set keeps rediscovering

**Darkening everything is not the same as increasing contrast.**
Proof 01 hit this with light type on a dark engraving and proof 03 hit the identical failure in a cool palette 200 lines of shader away, both fixed by capping the image's luminance below the type colour.
Proof 04 sharpened it: a cap that applies to the whole frame moves the type's background and the evidence by the same factor, so the ratio between them does not change and the page just gets dim.
Proof 05 hit it a fourth time in a fourth disguise, having tried to run a vertical gradient behind a column of prose.
Darken only what is behind the type, tuned against the worst ground the type will ever sit on rather than the intended one.
Proof 06 is the fifth encounter and the first that refuses the premise: rather than darken anything, move the type to where the frame is already dark, which is knowable if somebody measures it.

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
Proof 06 read the same clip as a turntable for an hour before measuring it and finding the object barely turns; the whole film is one lamp crossing a room.
Anything the runtime needs to know about the footage should be sampled by the extractor and written into the manifest, not transcribed by hand into a second place where it can drift.

**Measure the statistic the question is actually asking for.**
Proof 06's light probe averaged each cell, which is the obvious reduction, and averages hide spikes.
The question was "can white type sit here", one bright pixel under one glyph is enough to answer no, and an eighty-pixel cell averages a specular streak into nothing: it certified 9:1 on type that measured 1.1:1 and survived two screenshot reviews doing it.
Averages answer "how bright is this" and maxima answer "is anything bright here", and those are different questions.
The same proof also had to move the probe off the source video and onto the encoded frames, because lossy compression overshoots and can make a peak brighter than the original.

**An instrument cannot validate itself.**
The averaged probe would have confirmed proof 06's placements forever, because the probe was the thing that was wrong.
It was caught by decoding the shipped frames in a browser and reading the actual pixels under the actual type.
Whatever a page claims, check the claim against the artefact rather than against the model that produced it.

## Status

All eight verified in Chromium: frame range reaches both ends of the sequence, phones request zero desktop frames, reduced motion renders unclipped and fully inert, no page errors, no horizontal overflow.

Proofs 04 to 08 additionally survive every frame request being blocked, degrading to stacked copy rather than to a black canvas.
Proofs 04 and 05 survive WebGL being unavailable; proofs 06, 07 and 08 have no WebGL path to lose.

Proof 06 is measured against the frozen-flight defect proof 04 shipped and against its own: 120 of 120 frames reachable, longest frozen run 0.8% of scroll, p99 frame time 9.3ms, zero frames over 32ms, zero horizontal overflow at eight widths from 1440 down to 320.
Its contrast guarantee is checked by decoding the shipped frames and reading the pixels under the type rather than by trusting its own probe, which is how the probe's defect was found.

**Proof 06 is the only one tested outside Chromium**, in WebKit and Firefox, both of which scrub, solve and render without error.
The other seven remain Chromium only, which for proofs 07 and 08 is a specific gap rather than a general one: it masks its canvas with `mask-composite`, and that is the one declaration in the set most likely to differ between engines.

Proofs 07 and 08 each reach every frame of their sequence across 600 scroll steps, request zero desktop frames on a 390px touch viewport, and have no horizontal overflow at eleven widths from 1920 down to 320.
Porting 07's layout to 08's footage found a defect in 07 that its own verification had missed: its acts were laid out in a centred 84rem box while the columns keeping the copy clear of the food are in `vw`, so at 2000px the headline ran 240px into the burger. Invisible at 1440, which is the only width it had ever been screenshotted at.

Nothing here has ever been scrolled with a real trackpad, which is the gap proof 04's worst defect came through, and the three engines above were tested headless.
The `<img>` fallback path has never been exercised in any proof.
The 2D-canvas fallback is exercised in proofs 04 and 05; proof 03's loses the most and has never been run.

Proofs 04, 05 and 06 are built on real third-party footage that is not in this repo.
Their measurements above were taken against those clips.
See [04](poc-04-launch/README.md), [05](poc-05-teardown/README.md) and [06](poc-06-roast/README.md).
Proofs 07 and 08 ship their clips' frames, so their measurements are reproducible from a clone.
