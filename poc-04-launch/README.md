# Proof 04 - Launch page

Run it at <http://localhost:8765/poc-04-launch/> with a server started from the repo root.

> **This proof ships without its footage, so it will not run on a fresh clone.**
>
> It was built against a promotional clip for **Kling**, a real and unrelated AI video product, used as placeholder material during development.
> That clip is not ours to redistribute: Kling's interface is visible along the bottom of most frames and its logo appears on a figure inside the flight.
> Nothing here is affiliated with or endorsed by that product.
> `poc-04-launch/frames/` is therefore gitignored, and the copy on the page still describes what that clip demonstrates.
>
> To run it, supply a clip of your own. Anything with a few distinct segments works; the copy will describe the wrong thing until you rewrite it.

Building the frames is one command:

```sh
./tools/extract-frames.sh -i build/your-clip.mp4 -o poc-04-launch/frames -p product -W 1280 -H 720 -q 13
```

`src/flight.js` declares the clip's hard cuts as `CUTS`, measured with ffmpeg scene detection, and derives the beat ranges from them.
A new clip needs those three numbers re-measured and one focus point per segment. Nothing else.

## Why this proof exists

Proofs 01 to 03 are demonstrations of a technique.
Their copy exists so there is something to put over the image; none of them has a call to action, a price, or an objection to answer.

This one inverts the hierarchy.
The argument comes first and the technique is subordinate to it, which turns out to change almost every decision.

## What actually changed

**The image stopped being decoration.**
In the other three proofs, destroying the source *is* the effect: one-bit dither, four-colour halftone, velocity smear.
On a launch page the footage is evidence, usually a screen recording or a device shot, and whatever it was proving has to survive.
So `focus.js` is the first non-destructive renderer in the set: push-in, focus region, dimmed and desaturated surround, brand tint as a lift rather than a remap.
Turn the uniforms to zero and the footage comes back intact, which is not true of any other renderer here.

**The hero carries no canvas.**
Every other proof opens on a full-screen loader, which is right for a demo and fatal for a landing page: the first thing a visitor meets is a progress bar for content they did not ask for.
Here the proposition is plain HTML, complete at first paint, and the flight is an enhancement to an argument that already stands without it.

**The flight is a section, not the page.**
Proofs 01 and 02 make the page the flight; proof 03 makes the flight the page's backdrop.
Neither leaves a sensible place to put a pricing table.
This one gives the scrubbed sequence a single scroll-locked section and keeps the rest of the document ordinary.
That is also the honest version of the technique: real product pages do not scrub for their whole height.

**There is no pacing table, and that is a correction.**
Proofs 01 and 02 hold the image still while a beat is read. This one tried the same thing and it was the worst decision in the proof: measured, 83% of the flight's scroll rendered a frozen image and only 39 of the 180 frames were reachable at all.

The error was conceptual. A hold is fine when the image is decoration, which is what proofs 01 and 02 are drawing. Here the image is evidence and the evidence is a *transformation*, so holding it still throws away the thing that was doing the arguing.

Scroll position is now frame position, linearly, and the image never stops. What survives is the alignment with the footage: the clip's three hard cuts are declared as measured data, each beat covers exactly one segment between them, and the copy is off screen while a cut happens. A cut always lands between two beats, which reads as a chapter break rather than a glitch.

The cost is real control. There is no way to say "hold here, this line matters more", and section height is now the only pacing instrument. See [the notes](docs/NOTES.md#4-the-pacing-table-was-the-worst-decision-in-the-proof).

**There is a funnel.**
Sticky CTA gated on the hero's own CTA leaving the viewport, scroll-depth milestones, section reach in order, CTA click attribution, all pushed to `window.dataLayer`.
None of it depends on WebGL, on the frame sequence, or on anything having loaded.

## Comparison across the set

| | 01 dither | 02 halftone | 03 warp | 04 launch |
| --- | --- | --- | --- | --- |
| Image is | Decoration | Decoration | Decoration | Evidence |
| Treatment | Destructive | Destructive | Destructive | Non-destructive |
| Architecture | Page is the flight | Page is the flight | Flight is the backdrop | Flight is a section |
| Opens on | Loader | Loader | Loader | The proposition |
| Pacing | Table, hand-tuned | Table, hand-tuned | None, by design | None, linear |
| Legibility device | Soft shadow pool | Hard paper panel | Frosted plate | The treatment itself |
| Typeface class | Serif | Grotesk | Mono | System UI |
| Has a CTA | no | no | no | yes |
| Survives no-JS | no | no | no | yes, minus the flight |
| Payload | 11 MB | 7.3 MB | 6.1 MB | 5.7 MB |

The payload is the lightest in the set at the highest resolution, which was predicted in these notes before the real footage arrived and is worth one line of explanation: real footage is mostly sky, skin, studio wall and interface, and JPEG compresses all of that well. The synthesised fractal the other three proofs use is high-entropy noise and is close to the worst case.

## Files

| Path | Role |
| --- | --- |
| `src/focus.js` | Non-destructive renderer: push-in, focus region, surround grade |
| `src/flight.js` | Section-scoped linear scrub, beats derived from the clip's cuts |
| `src/funnel.js` | Sticky CTA, scroll depth, section reach, CTA attribution |
| `src/frames.js` | Progressive loader, identical to proofs 01 to 03 |
| `src/site.css` | Layout for a page that happens to contain a flight |
| `docs/NOTES.md` | Reasoning, measurements and the bugs found |

## About the brand and the footage

Coverage does not exist.
Every figure, quotation and price on the page was invented to give the layout something real-shaped to carry, and the colophon says so on the page itself rather than only here.
The name follows the set's convention of borrowing a real word: in film, coverage is all the extra angles and shot sizes you shoot so the scene can actually be cut together, and "we did not get the coverage" is the classic thing you discover in the edit.
It has not been trademark-checked, same as PERIHELION, QUARTO and SLIPSTREAM before it.

The footage is a different matter and a stricter one.
It belongs to Kling, it shows Kling's interface, and one segment shows a figure with the Kling logo on its chest.
The proposition on this page was written from what that clip demonstrates, which is the right way to build a page around a video and also means the page is describing somebody else's product in an invented brand's voice.
The colophon discloses all of it in the page body, and the page does not leave this machine until the footage is replaced.
An earlier version parked beat 01 on a frame that kept the logo off screen; now that the image never stops, the robot is simply part of the flight and there is no placement that hides it.
Disclosure is doing the work, not framing.
