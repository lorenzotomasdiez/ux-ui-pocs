# Research and provenance

Where every idea in this repo came from, and which parts are original.

This document exists because the technique is widely circulated as an AI showcase, and it is worth being precise about what is genuinely novel and what is a decade old.

## The brief

The starting point was a set of resources describing a viral landing page built from AI-generated video.
The described pipeline was:

- Stills generated with GPT Image 2 via Higgsfield, using a reusable prompt skeleton to hold a consistent classical-painting style.
- Motion added with Seedance 2.0, turning those stills into slow films.
- Build done with Claude Code, straight to production, no Figma.
- Technically: a pinned canvas, scroll mapped to video frames, WebGL underneath with DOM on top, easing and a pacing table.
- Cost quoted at roughly US$160 in Higgsfield credits.

## Sources consulted

### 1. MindStudio, "How to Make the Viral Dithered Website Effect for Under $1"

<https://mindstudio.ai/blog/ai-dithering-effect-website-tutorial>

Fetched and read in full.

Useful:

- Confirms the tool stack: Nano Banana Pro or GPT Image for stills, accessed through Higgsfield as an aggregator, Seedance 2.0 for image-to-video, a Claude model for the code.
- Playback is deliberately stepped at roughly 11 frames per second rather than smooth.
- Renaissance paintings, gothic architecture and grand historical scenes work best because that imagery "survives the degradation into dots and jumpy frames."
- Cost breakdown: cents per image batch, 25 to 50 cents per video clip, roughly 10 cents in tokens for the code.

Not useful:

- Contains no code at all.
- The "under $1" figure is honest for one clip and misleading for a full multi-scene site.

What this repo took from it: the insight that high-contrast, heavily shadowed imagery survives 1-bit quantisation.
That directly informed the choice of source footage and the tonal grade in `tools/extract-frames.sh`.

### 2. Chase AI, "One-Shot a Scroll Animation Website With AI"

<https://www.chaseai.io/blog/one-shot-scroll-animation-website-ai-skill>

Fetched and read in full.

This was the most technically detailed source.
It documents the `scroll-world` skill's pipeline:

- Interview, then scene planning with generation-count estimates.
- An anchor frame generated first, establishing art direction for all subsequent scenes.
- Connector clips and cross-fades between scenes to preserve continuity.
- FFmpeg pulls individual frames out one by one.
- Frames mapped to scroll positions with easing and preloading.

Real cost figures, which are far more credible than the "under $1" claim:

- 6-scene build: roughly 800 Higgsfield credits.
- 4-scene build: roughly 530 to 650 credits, described as the sweet spot.
- A four-scene build with about 10 generations takes roughly 32 minutes.

What this repo took from it: the confirmation that FFmpeg frame extraction is the standard approach, and the cost model used in the write-up.

### 3. scroll-world (Claude Code skill)

<https://github.com/cth9191/scroll-world> and the fork at <https://github.com/oso95/scroll-world>

**Not read.**
Only the search-result summaries and the Chase AI write-up about it were consulted.
No source code from either repo was opened, and no code in this repo derives from them.

This matters in both directions.
It means there is nothing borrowed, and it also means they have very likely solved problems here better, in particular the connector clips between scenes and SSIM verification of the seams.
Anyone extending this repo toward multi-scene flights should read theirs first.

### 4. krishnasinghprojects/Random

<https://github.com/krishnasinghprojects/Random>

Verified after the fact.
Genuinely a single HTML file.
It calls Gemini 2.5 Flash over the REST API, stores the user's API key in `localStorage`, strips markdown fences off the response, and injects the result via `contentFrame.srcdoc`.

Rejected for this project.
It solves a different problem, per-visit regeneration, and cannot be deployed as a product because every visitor needs to supply their own API key.

It is also fundamentally incompatible with the scroll-scrub technique.
Generating fresh video per visit costs money per pageview and takes minutes.
If per-visit variation is wanted here, the right move is to vary the deterministic layer, palette, dither cell size, copy, over a fixed frame set.

### 5. brandonwingerair/classical-tech-design-site

<https://github.com/brandonwingerair/classical-tech-design-site>

Verified after the fact.
HTML5, CSS3 and SCSS only.
Partials for animated lines, reset and responsive rules.
No JavaScript, no canvas, no video, no scroll-driven animation.
The README credits a Dribbble design by Nick Hart as the inspiration.

Used only as aesthetic reference for the classical-plus-modern pairing.
No code taken.

## Provenance of the implementation

### Borrowed, and old

**The scroll-scrub technique itself.**
A `position: sticky` canvas with scroll offset mapped to a frame index is the pattern Apple has used on product pages for roughly a decade.
It predates every tool in the brief.
The AI pipeline replaces only the footage; the runtime is unchanged.

**Frames as individual images rather than a `<video>` element.**
This is not a stylistic choice.
Browsers cannot seek video reliably enough to scrub it frame by frame, and iOS Safari is the worst offender.
Every implementation of this technique lands on image sequences for the same reason.

**Ordered dithering with a Bayer matrix.**
A standard algorithm dating to the 1970s.

**The compact GLSL Bayer implementation.**
The recursive `bayer2` / `bayer4` / `bayer8` trick in `src/dither.js` is a snippet that has circulated in shader communities for years.
It was written from memory, not derived.
It exists because GLSL ES 1.0 cannot index a const array with a varying expression, so the usual 64-entry lookup table is unavailable.

**The overall aesthetic.**
Classical engraving, 1-bit quantisation, serif type on near-black.
Taken directly from the reference material in the brief.

### Original to this repo

**Using ffmpeg's `mandelbrot` filter as placeholder footage.**
This is the decision that makes the POC cost nothing.
A deep mandelbrot dive gives a continuous camera move with no cuts and a tonal range that reads as a copperplate engraving once dithered.
It is a convincing stand-in for a generated flight.

**The payload analysis and resolution tiering.**
None of the sources discuss payload, which is the constraint that actually decides whether the technique ships.
See `docs/BUILD-LOG.md` for the measurements.

**The contrast strategy.**
Capping the image's tonal ceiling below the type colour rather than layering scrims on top.
The underlying design principle is well known; the diagnosis that it was the root cause here was made during the build.

**Progressive stride loading.**
Loading in passes of every 12th, 6th, 3rd, then every frame, with nearest-loaded-frame fallback.
Standard technique, applied here specifically so the page goes interactive at 30 of 180 frames.

**Everything else.**
The pacing table, the device tiering, the reduced-motion path, the HTML, the CSS, the copy, and the placeholder brand name.

### On the brand name

"PERIHELION" was invented for this POC.
A perihelion is the point in an orbit closest to the sun, chosen because the footage is a continuous zoom inward toward a point, and because the word sounds like an observatory or an institute, which suits the serif type.

It has not been checked against real trademarks.
It is a common astronomy term and there is almost certainly a real company using it.
Replace it before this becomes anything more than a local POC.
