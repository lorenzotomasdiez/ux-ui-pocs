# Proof 03 build notes

## 1. Choosing the footage

Displacement smears the image laterally, so the source had to survive being stretched.
A busy, high-frequency clip smears into mud; one with strong directional structure smears into what looks like motion.

The region chosen (`-1.7490863748149, 0.0000000929`, the needle on the real axis) already reads as a horizontal spine with symmetrical wings, so a vertical smear works with the composition rather than against it.

Palette is a fourth grade profile, `cool`: black to deep blue to electric cyan to white.
A narrow hue range keeps a smear reading as motion; a wide one turns every smear into a muddy colour accident.

## 2. Payload

Extracted at 960x540 q14: **6.1 MB**, against proof 01's 11 MB at the same resolution in grayscale.

This is the most useful measurement in the repo so far.
Proof 01's fractal noise is high-entropy and JPEG fights it; this clip is mostly smooth gradients, which cost almost nothing.

Three proofs, three payloads, and resolution predicted none of them:

| Proof | Resolution | Channels | Payload |
| --- | --- | --- | --- |
| 01 | 960x540 | grayscale | 11 MB |
| 02 | 768x432 | colour | 7.3 MB |
| 03 | 960x540 | colour | 6.1 MB |

The takeaway: pick the resolution from the effective cell size of the treatment, then measure. Do not estimate from dimensions.

## 3. Bugs found

### Reduced motion only removed half the motion

The renderer was passed `reduceMotion ? 0 : velocity`, so the distortion correctly went flat.
But the position itself was still eased every frame, and the drift meter still animated.

Proofs 01 and 02 snap position to target under reduced motion.
This one did not, which meant the preference removed the warp but left the drift and a bar animating in the corner.

Fix: snap `current` to `target` and force `velocity` to `0` at the source, so every downstream consumer, shader and meter alike, is inert.

Confirmed: the drift meter reads exactly `0` / `idle` under reduced motion, where it previously read `0.392` / `down`.

### The opening band had two seams down the viewport

The hero was a centred `min(60rem, 100%)` frosted band.
Because the backdrop is fixed and full-bleed, the band's left and right edges showed as two soft vertical seams that read as a rendering artefact rather than as a design decision.

Fix: full-bleed band, with the copy held to a measure by `padding-inline: max(var(--gutter), calc(50% - 30rem))` instead of by the band's width.

### A tonal ceiling was needed, again

This clip runs from near-black to near-white across the flight, and the copy is near-white.
In the bright half of the footage the backdrop reached the type colour.

This is exactly the failure proof 01 hit, in a different palette.
The fix is the same and it is worth stating as a rule for the set: **cap the image's luminance below the type colour**.
Adding scrim on top does not work, because the problem is the ratio, not the amount of darkening.

Here it is a single multiply in the shader, `uCeiling = 0.62`, applied after grading so hue is preserved.

## 4. A false alarm worth recording

A screenshot taken 80 ms into a fast scroll showed the copy badly washed out, and the obvious reading was that the frosted plate lacked contrast against a bright backdrop.

It was not.
Sections fade in on an `IntersectionObserver` with a 0.9s transition, and the screenshot caught that transition mid-flight.
At rest the same section is perfectly legible.

The lesson is about the test, not the page: a screenshot taken during a deliberate entrance animation cannot be used to judge contrast.
The tonal ceiling above was still the right change for the bright end of the clip, but it was adopted partly on the strength of a misread frame, which is worth being honest about.

## 5. Verification

| Check | Result |
| --- | --- |
| Frame at scroll start | `001 / 180` |
| Frame at scroll end | `180 / 180` |
| Drift at rest | `0.001`, idle |
| Drift while scrolling down | `0.454`, down |
| Drift while scrolling up | `0.624`, up |
| Drift after settling | `0.001`, idle |
| Drift under reduced motion | `0`, idle |
| Desktop frames requested at 390x844 | 0 |
| Horizontal scroll possible | no |
| Console errors | none |

The velocity checks are the meaningful ones here, since velocity is the whole premise.
Direction had to be measured with `behavior: 'instant'` and a full settle between reversals; with smooth scrolling the previous move was still in flight and an upward scroll reported as downward.
That was a flaw in the test, not in the page, but it took a second pass to establish which.

## 6. Not done

- **15 texture samples per fragment on desktop, 9 on mobile.** Never profiled on real hardware. This is by far the most expensive shader in the set and the mobile tier is a guess.
- **The `pointermove` listener is on `window`**, so the bulge tracks the cursor even over the copy. Arguably correct, never tested against a stylus or touch.
- **The 2D fallback drops every effect**, so a browser without WebGL gets a plain image with no velocity response at all. That is a larger downgrade than in the other two proofs.
- **No WebP or AVIF tier**, same gap across the set.
- **The name SLIPSTREAM is a placeholder** and has not been trademark-checked.
