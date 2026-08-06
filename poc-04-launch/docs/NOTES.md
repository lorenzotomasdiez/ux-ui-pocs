# Proof 04 build notes

## 0. What the real footage changed

The layout, the funnel and the fallbacks were built and verified against a synthesised stand-in before the real clip existed.
When the clip arrived, four things changed and one prediction held.

**The clip is a four-act structure with three hard cuts**, at frame progress 0.242, 0.496 and 0.766: subject swap, hair colour, multi-angle grid, shot sizes.
The advice given before the clip was chosen was to avoid cuts, because a hard cut mid-scrub reads as a bug.
That advice was wrong for this clip. See section 4.

**The clip has the product's own interface burned into every frame**, along the bottom centre.
That was also on the do-not-want list, and it is also the most valuable thing in the footage: the prompt bar is what the video is proving.
The cost is that the page had to lay out around the video rather than the other way round. See section 6.

**The grade had to be retuned from scratch.**
The numbers tuned against a blazing synthetic clip buried real footage. See section 3.

**The copy was rewritten entirely.**
The placeholder narrative was a deploy-safety tool. The clip demonstrates prompt-driven direction of existing footage, so the product became one, named for the film term.

**The prediction that held**: these notes said real product footage should come in well under the stand-in at the same dimensions.
It did, by a wide margin. 8.2 MB became 5.7 MB. See section 8.

## 1. The decision that set everything else

The brief was a SaaS launch, built on the narrative of a real video.
The video was not available yet, so the first useful question was which parts of the work depended on it and which did not.

The answer split cleanly.
The copy, the beat timings and the grade all depend on what is actually on screen.
The architecture, the funnel, the fallbacks and the non-destructive treatment do not.
So the second group got built and verified first, against a stand-in clip, and the notes below are about that half.

Writing the copy before seeing the footage would have produced exactly the failure this set already learned about in proof 02: text floating over images that do not support it.

## 2. Why the treatment had to stop being destructive

This is the thing that makes proof 04 worth building rather than reskinning.

Proofs 01, 02 and 03 all destroy the source, and in each case that is the effect.
A one-bit dither throws away 254 levels; a CMYK halftone throws away the pixel grid; a velocity smear throws away spatial detail.
None of it costs anything, because in those proofs the image is decoration.

On a product launch page the image is evidence.
It is a screen recording, a device shot, or a person using the thing, and it was chosen because it proves something.
Running it through a halftone destroys the only asset on the page that was doing sales work.

So `focus.js` does only what a colourist would do to a hero shot:

- a slow push-in, so scroll reads as approach rather than as playback
- a focus region held fully sharp and fully saturated
- the surround dimmed and desaturated, **never blurred**
- a brand tint applied as a lift rather than a remap, so hue survives
- the tonal ceiling the whole set keeps rediscovering

Not blurring the surround is deliberate.
A blur needs multiple taps, and more importantly it announces itself as a post effect.
Dim plus desaturate reads as depth of field and lighting, which is what the eye already expects from a camera.

The `product` grade profile in `tools/extract-frames.sh` follows the same rule: contrast, saturation, a slight black lift and a sharpen, and no curves at all.
The other three profiles all remap luminance and discard the source's own colour.

## 3. The legibility device is the treatment

The set has now produced four of these:

| Proof | Device |
| --- | --- |
| 01 | Soft radial shadow pool under the copy |
| 02 | Hard-edged opaque paper panel |
| 03 | Frosted blurred plate |
| 04 | The shader dims the surround, and the copy is placed in it |

Proof 04's is the only one that is mostly not in the DOM.
The focus region and the legibility device are the same mechanism, which means there is exactly one number to tune instead of two competing ones.
A CSS gradient still insures the outer edges, where the focus falloff has not reached full strength.

The tuning rule that fell out of it: **the surround has to clear the type by a margin that holds for the brightest frame in the sequence, not the average one.**
This clip's third segment is a white studio, so it sets the floor on its own.

### The lever I was pulling was the wrong one

Against the synthetic stand-in the numbers landed at `dim: 0.58`, `ceiling: 0.68`, and they looked fine, because a mandelbrot has no evidence in it to destroy.

Against real footage they were badly wrong.
The first render of the actual clip was murky: the ice cream, the face, the studio all sat behind a grey film, and the prompt bar the video exists to demonstrate was barely readable.

`ceiling` multiplies **everything**, focus region included.
Pulling it down to buy legibility darkens the evidence and the copy's background in equal measure, so the contrast ratio between them does not move at all.
It is the wrong lever for legibility, and it was doing nothing except making the page dim.

`dim` applies only outside the focus region, which is exactly where the copy sits.
That is the lever.

Final split: `dim: 0.62` doing all the legibility work, `ceiling: 0.86` doing only what it was named for, keeping the brightest highlights below the type colour.
The evidence is bright again and the copy did not get harder to read.

This is worth stating generally, because it is the same shape as the mistake the whole set keeps making with scrims: **darkening everything is not the same as increasing contrast.**

## 4. The pacing table was the worst decision in the proof

This section used to argue the opposite, and the argument was wrong.
It is left here as a correction rather than quietly rewritten, because it failed in an instructive way.

### What it did

Proofs 01 and 02 hold the image still while a beat is on screen, on the theory that a hold is where a claim gets read.
Proof 04 inherited that and improved on it: instead of a hand-tuned anchor table kept in sync with the beats by hand, each beat declared its own frame position and the table was derived from them.

The derivation was a genuine improvement.
What it derived was the problem.

### What it actually produced

Measured across the flight in two hundred steps:

| | Before | After |
| --- | --- | --- |
| Scroll rendering a frozen image | **83.1%** | 1% per run, which is sampling noise |
| Frames reachable at all | **39 of 180** | 179 of 180 |
| Longest frozen run | 23.4% of the scroll | 1% |

Four holds of roughly a fifth of the scroll each, and all 180 frames crammed into the four slivers between them.
Read back as an experience: stuck, lurch, stuck, lurch.
One hundred and forty-one frames were never visible at any scroll position.

The report was "it jams if you don't scroll slowly enough, and even slowly, several stretches render the same image".
Both halves of that are the same defect, and the table above is what it looks like from the inside.

Frame times were fine throughout, p99 of 9ms with nothing over 32ms, which is worth recording because "it jams" sounds like a performance problem and measuring it first is what stopped an afternoon going into the renderer.

### The conceptual error underneath it

A hold is correct when the image is decoration.
Proofs 01 and 02 are dithered fractal noise, so stopping on a good-looking frame costs nothing: no frame was saying anything the previous one was not.

Here the image is evidence, and the evidence is a **transformation**.
A statue becoming an ice cream is the entire claim of beat 01.
Holding still on the finished ice cream throws away the part that was doing the arguing, and pays for it with a page that feels broken.

So the rule from section 2 has a second half.
If the image is evidence, do not destroy it **and do not stop it**.
Both are ways of spending the payload on something the page then refuses to show.

### What replaced it

The pacing function is gone.
Scroll position is frame position, linearly, and the image never stops.

What survived is the alignment with the clip's structure, and it is now derived in the other direction.
The three hard cuts are declared as measured data, each beat covers exactly one segment between them, and `GAP` holds the copy off screen for 3% of scroll either side of a cut.
A cut therefore always lands between two beats.
That was the good half of the original idea and it never needed the holds to work.

Three other numbers moved with it:

- **Section height, 480vh to 600vh.** With a linear map, section height is the only thing setting how fast the footage runs. At 480vh a frame was every 19px of scroll, so one wheel notch skipped four of them. At 600vh it is every 25px.
- **Smoothing, 0.14 to 0.26.** The old value converged in about thirty frames, half a second, so a fast flick left the image visibly trailing the page. The pacing table had been hiding that, because most of the time there was nothing to converge to.
- **Beat fade, 0.5s to 0.32s.** The copy-free gap around a cut is about 270px of scroll, and at any normal speed a half-second fade was still running when the next beat arrived.

### What it cost

Real control.
There is now no way to say "hold here, this line matters more", and section height is a blunt instrument for pacing four beats that might not deserve equal time.
Proofs 01 and 02 can do that and this cannot.

That is the right trade for footage that is arguing something.
It would be the wrong trade for theirs.

## 5. The funnel, and why it runs first

`initFunnel()` is called before `initFlight()`, unconditionally, outside the `try`.

If the flight throws, the page is still a page: the proposition, the proof, the pricing and the objections are all in the markup, all reachable, and all still measured.
The effect is the enhancement; the funnel is the baseline.
That inversion is the largest single difference between this proof and the other three, and it is worth stating as the general rule: **on a page that has to convert, nothing load-bearing can be downstream of the effect.**

What it records: page view, scroll-depth milestones at 25/50/75/90/100, section reach in order, and CTA clicks with the depth at which they happened.
Everything goes to `window.dataLayer`, the array shape GTM and most vendors already consume, so pointing it at a real destination is a tag and not a rewrite.
Nothing is sent anywhere from here.

## 6. Laying the page out around the video

The clip has the product's own prompt bar composited into the bottom centre of every frame.
That was explicitly on the list of things to avoid when choosing footage, and it is also the single most persuasive thing in the clip: without it you are watching a statue become an ice cream for no stated reason.

Keeping it meant giving the bottom-centre band of the viewport back to the video, and three pieces of interface had to move:

| Element | Was | Now | Why |
| --- | --- | --- | --- |
| Sticky CTA | Bottom centre | Bottom right, compact | Sat directly on the prompt bar |
| Its reassurance line | Shown | Removed | Made the pill wide enough to reach back into the longest prompts |
| Frame readout | Bottom right | Bottom left | Bottom right now belongs to the CTA |

The sticky CTA also stays a compact right-anchored pill on phones rather than becoming the conventional full-width bar, for the same reason: a full-width bar covers the prompt bar.

None of these are large changes, and that is the point worth recording.
**Footage with interface in it is a layout constraint, not a content one**, and it is much cheaper to know that before commissioning a clip than after.

## 7. Bugs found

### Scroll depth measured the wrong thing at first

Depth is recorded against the furthest point *reached*, not the current position.
Measuring live position reports a lower number for someone who read the page twice than for someone who bounced off the bottom, which is exactly backwards.

### The section observer never saw the flight

Section reach used `threshold: 0.35`, which is the obvious implementation and is broken here.
The flight section is 480vh, so it can never have 35% of *itself* on screen, and it never reported a view.

The first verification run recorded one section out of five, and the one it caught was the short closing block at the bottom of the page.
It looked like a page where nobody reaches the argument, which is the failure mode this instrumentation exists to detect, so a plausible-looking wrong number was pointing at a bug in the measurement rather than at a bug in the page.

Fix: `threshold: 0` with `rootMargin: '-45% 0px -45% 0px'`, which squeezes the observation root to a band across the middle of the viewport.
A section counts as viewed when any part of it crosses the centre, which is height-independent.
After the fix all five fire, in document order.

### The verification itself was wrong before the code was

The first run jumped between scroll positions with `scrollTo`, and an IntersectionObserver reports the state it is in, not the states it was teleported past.
Even with the observer fixed, the jumped run would have under-reported.
The suite now steps through the document in sixty increments.

This is the second time in this repo that a test artefact looked like a page bug: proof 03 had an upward scroll report as downward because smooth scrolling left the previous move in flight.

### The flight opened on a beat of nothing

Beat 01 entered at progress `0.06`, which left a stretch at the top of the section showing a treated image and no copy at all.
On a demo that is a breath. On a launch page it is a moment of "what am I looking at" that buys nothing. Moved to `0.03`.

### Every proof in the set ships a 404

The favicon.
Nobody noticed for three proofs because nobody was ever going to bookmark them, but a launch page that 404s on its own tab icon is broken in a small, visible, entirely avoidable way.
Fixed here with an inline SVG data URI, so it costs no request and cannot fail.

## 8. Payload

Extracted at 1280x720 q13: **5.7 MB desktop, 2.1 MB mobile**.

The lightest in the set, at the highest resolution in the set, carrying full colour and the least destructive treatment.

| Proof | Resolution | Source | Treatment | Payload |
| --- | --- | --- | --- | --- |
| 01 | 960x540 | Synthetic fractal | 1-bit dither | 11 MB |
| 02 | 768x432 | Synthetic fractal | CMYK halftone | 7.3 MB |
| 03 | 960x540 | Synthetic fractal | Velocity smear | 6.1 MB |
| 04 | 1280x720 | Real footage | Non-destructive | 5.7 MB |

These notes predicted this before the real clip existed, and the stand-in measurement is the reason the prediction was worth writing down: the same shot list at the same dimensions came to 8.2 MB when it was fractal noise and 5.7 MB when it was real footage.

Real footage is mostly sky, skin, studio wall and flat interface, all of which JPEG handles well.
A mandelbrot is high-entropy noise and close to the worst case.

So the rule the set has been circling since proof 01 can now be stated properly: **resolution predicts nothing about payload, and neither does colour depth. Entropy does.**
Measure the actual footage, and do not benchmark against a synthetic stand-in, because the stand-in will be pessimistic in a way that has nothing to do with the real clip.

## 9. Verification

Run against Chromium at 1440x900 unless noted.

| Check | Result |
| --- | --- |
| Hero title and CTA visible before the sequence is ready | yes, `is-ready` still false |
| Frame at flight start | `001 / 180` |
| Frame at flight end | `180 / 180` |
| Beat 01 live at its range, others not | yes, `028 / 180`, inside segment A |
| Beat 02 live at its range, others not | yes, `080 / 180`, inside segment B |
| Beat 03 live at its range, others not | yes, `129 / 180`, inside segment C |
| Beat 04 live at its range, others not | yes, `171 / 180`, inside segment D |
| Sticky CTA hidden at the top of the page | yes |
| Sticky CTA shown after the hero leaves | yes |
| Scroll depth after a full pass | 100% |
| Section reach | how, proof, pricing, faq, close, in order |
| CTA click attribution | `hero-secondary` recorded |
| Desktop frames requested at 390x844 | 0 of 180 |
| Mobile frames requested at 390x844 | 180 of 180 |
| Horizontal scroll, all three viewports | none |
| Console errors | none |
| Reduced motion: section height | 1458px, unpinned |
| Reduced motion: beats visible and unclipped | yes |
| WebGL disabled: page renders and reaches ready | yes, 2D fallback paints |
| All frame requests blocked: hero CTA, pricing, funnel | all present and working |

The last two rows are the ones that matter most for this proof, because they are the ones the other three would fail.

## 10. Not done

- **The footage is not licensed.** It is a Kling promotional clip used as placeholder material, complete with Kling's interface and, in one segment, its logo on a figure's chest. Now that the image never stops, no beat placement hides that; the colophon discloses it in the page body instead. The page cannot be published in this state.
- **The copy is written to a placeholder product.** Coverage does not exist and every number on the page is invented. The colophon says so on the page.
- **Nobody has watched the flight at real scroll speed on a trackpad.** The linear map and the frame-time numbers were measured programmatically, and programmatic scrolling is not the same input as a hand on a trackpad. This is exactly the gap that let the frozen-image defect ship in the first place.
- **Section height is the only pacing instrument left.** Four beats get equal time because they get equal scroll, whether or not they deserve it.
- **Reduced motion shows a single still frame.** The section unpins, so its scroll travel goes negative and the flight parks on frame 001. That is correct behaviour and it is also a slightly dull banner; a deliberate hero frame would be better than whichever frame happens to be first.
- **No form.** The CTAs are anchors. A real launch page needs a signup path, and that is where the funnel's `cta_click` events would become worth something.
- **No A/B hook.** The one thing a launch page always eventually needs and the one thing this does not have.
- **`prefers-reduced-data` is not honoured**, only `saveData` via the network API.
- **No WebP or AVIF tier**, same gap across the whole set.
- **Chromium only**, same gap across the whole set.
