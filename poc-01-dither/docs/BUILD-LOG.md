# Build log

The chronological account: what was tried, what the numbers were, what broke, and what is still unverified.

Environment: macOS (Darwin 25.5.0), ffmpeg 7.1.1, node 26.4.0, Chromium 1234 via a cached Playwright install.

## 1. Choosing the placeholder footage

The goal was to prove the runtime without spending anything on generation.

ffmpeg's `mandelbrot` source was chosen because a deep dive produces a continuous camera move with no cuts, and because the iteration bands read as engraved contour lines once quantised.
That matches the MindStudio observation that heavily shadowed, high-contrast imagery survives 1-bit degradation.

**First attempt**, `start_scale=2.8:end_scale=0.0004`:

The opening frames showed the recognisable whole Mandelbrot set, which reads as a cartoon blob rather than a landscape.
The later frames were excellent.

**Fix**: `start_scale=0.045:end_scale=0.00012`, `maxiter` raised from 1200 to 1400.

This puts the entire six-second flight inside the detailed boundary region.
Frame 1 has a large dark void on the right, which turned out to be useful negative space.

## 2. Payload, which is the real constraint

None of the source articles discuss file size.
It is the thing that actually decides whether this technique is shippable.

**First full extraction**, 1440x810, `-q:v 6`:

```
desktop: 180 frames, 29M
mobile:  180 frames, 6.2M
```

29MB is not shippable.

An early quality sweep at 1440x810 suggested q=12 would land around 9MB.
That number was wrong, and the reason is worth recording: the sweep measured the first 5 frames of the *original* clip, which were the low-entropy recognisable-set frames.
Fractal detail is high-entropy and JPEG struggles with it, so the deep-zoom frames are far heavier than the opening ones.

Lesson: benchmark on a representative sample, not the first N frames.

**Second attempt**, 1280x720 q12: 23MB. Still too heavy.

**The insight that fixed it**: the shader quantises to two tones at roughly 2px cells.
Source resolution meaningfully above the effective cell resolution is invisible in the output.

**Resolution sweep** on 20 representative frames of the new clip:

| Resolution | Quality | Per frame | Projected 180 |
| --- | --- | --- | --- |
| 960x540 | q14 | 34 KB | ~6 MB |
| 854x480 | q15 | 25 KB | ~4 MB |
| 768x432 | q16 | 20 KB | ~3 MB |

**Final**: desktop 960x540 q14, mobile 480x270 q16.

Actual output: desktop 11MB, mobile 2.2MB.

The 11MB overshoots the 6MB projection because even a 20-frame sample under-represents the densest frames near the end of the dive.
The projections in that table should be read as lower bounds.

Net result: 29MB to 11MB with no visible difference after dithering.

## 3. Legibility, three rounds

### Round 1: unreadable

First render put headlines at `#efe9dd` over an image whose paper tone was also `#efe9dd`.
The headline was illegible over bright frames and the lede was entirely lost.

The masthead used `mix-blend-mode: difference`, which made it dissolve into the dither.

**Fixes**:

- Image paper tone dropped to `#a49c8f`, so type sits above the image's whole tonal range rather than fighting the top of it.
- Shader vignette raised from 0.55 to 0.72.
- `mix-blend-mode` removed from the masthead.
- Per-beat radial shadow pools added instead of one flat scrim.

### Round 2: readable, but the pool showed

Headlines were now crisp, but the shadow pool rendered as a visibly hard-edged rectangle around each text block.

Also, on the tall left-aligned beats, the last line of body copy fell outside the pool and washed out.

**Cause**: the pool used `ellipse closest-side`, which is too tight for a wide short block.
Replacing it with `ellipse 116% 104%` made the falloff generous but introduced the hard rectangle.

### Round 3: the actual bug

`ellipse 82% 78%` still produced visible straight edges.
Measuring the edge position in the screenshot against the element box confirmed the cause.

**Radial-gradient radius percentages resolve against the full box dimensions, not half of them.**

So `82%` of an 896px-wide box is a 735px radius from a centre 448px in, reaching 1183px, well past the box edge.
The background box clips it, and the clip is a rectangle.

**Fix**: `ellipse 49% 49%`.
Anything at or above 50% overflows by definition.

A light text-shadow was added as insurance, since the dither is high-frequency and even inside the pool the smallest type benefits.

## 4. Bugs found during verification

### Desktop frames pushed onto phones

```html
<link rel="preload" as="image" href="frames/desktop/0001.jpg">
```

The tier is chosen at runtime, but this static hint fired unconditionally.
It forced a desktop-resolution frame onto the tier that can least afford it.

Caught by instrumenting a 390x844 page and reading `performance.getEntriesByType('resource')`.

**Fix**: removed, replaced with `modulepreload` for the script.
Re-verified: a phone viewport now requests 0 desktop frames and 58 mobile frames.

### Reduced motion clipped its own copy

The first reduced-motion rule collapsed `.flight` to `height: auto` and set `.flight__viewport` to `height: 70vh`.

But `.flight__canvas` is absolutely positioned and `.flight__viewport` has `overflow: hidden`.
The beats, now in normal flow, overflowed that 70vh box and were cut off mid-sentence.
The HUD counter floated in the middle of the page and the "SCROLL" hint was meaningless.

**Fix**: reduced motion gets a genuinely different layout.
The canvas goes into normal flow as a 62vh banner, the beats become ordinary stacked sections, and the HUD, scrim, hint and shadow pools are removed.

Confirmed by measuring the stage height before and after: 630px (clipped) to 2019px (correct).

## 5. Verification

Driven with Playwright against Chromium, scripts in the session scratchpad.

| Check | Result |
| --- | --- |
| Frame at scroll start | `001 / 180` |
| Frame at scroll end | `180 / 180` |
| Desktop frames requested at 390x844 | 0 |
| Mobile frames requested at 390x844 | 58 |
| Reduced-motion stage height | 2019px, nothing clipped |
| Console errors on load and scrub | none |
| Total document height at 1440x900 | 5584px |

Screenshots were taken at scroll positions 0, 0.28, 0.55 and 0.85 on desktop, at 0 and 0.28 on a 390x844 phone viewport, and full-page in reduced-motion mode.
Each round of legibility fixes was checked visually against those, not assumed.

## 6. Tooling friction worth remembering

**zsh does not word-split unquoted parameters.**
A benchmark loop using `set -- $spec` silently assigned the entire string to `$1`, leaving `$2` and `$3` empty, so ffmpeg received no output path.
The failure message was "At least one output file must be specified", which does not point at the cause.
Rewritten with explicit `${var%%:*}` parameter expansion.

**The globally installed Playwright CLI wanted a browser build that was not cached.**
It requested `chromium_headless_shell-1232`; the cache held 1187, 1208 and 1234.
Resolved by pointing `executablePath` at the cached 1234 full Chromium rather than downloading anything.

**`@playwright/cli`'s bundled playwright is CommonJS.**
`import { chromium } from ...` fails; a default import destructured afterwards works.

## 7. What is not done

- **No WebP or AVIF tier.** Either would likely halve the payload again. This is the highest-value next step.
- **Frames are not fingerprinted.** There is no cache-busting story for redeploys.
- **The pacing table is hand-tuned to this specific clip.** It will need retuning against real footage.
- **Only tested in Chromium.** The `<img>` fallback path in `frames.js` and the 2D canvas fallback in `dither.js` have not been exercised at all.
- **iOS Safari untested**, which is notable given that its video-seeking limitations are the entire reason the technique uses image sequences.
- **No multi-scene support.** Single continuous flight only. Connector clips and seam verification, which `scroll-world` handles, are absent.
- **The brand name has not been trademark-checked.**
