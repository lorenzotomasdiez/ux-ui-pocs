# Proof 02 - CMYK halftone

The same scroll-scrub engine as [proof 01](../poc-01-dither/), rendered as four-colour offset printing instead of a 1-bit dither.

Run it at <http://localhost:8765/poc-02-halftone/> with a server started from the repo root.

## Why this proof exists

Proof 01 could have been a one-off: a technique that happened to work for one aesthetic.
This one tests whether the engine is genuinely independent of the surface.

It is.
`frames.js` is byte-identical, and `scrub.js` differs only in which renderer it imports plus three constants.
Everything visible changed; nothing structural did.

## What is different

| | Proof 01 | Proof 02 |
| --- | --- | --- |
| Quantisation | 8x8 Bayer, two tones | Four CMYK screens, rotated |
| Cell size | 2.4px | 5.2px |
| Texture samples per fragment | 1 | 4 |
| Page | Dark, cold grey, serif | Light paper, warm ink, grotesk |
| Type over image | Light on dark | Dark on light |
| Legibility device | Soft radial shadow pool | Hard-edged paper panel with a rule |
| Source tier | 960x540 grayscale | 768x432 colour |
| Payload | 11 MB | 7.3 MB |

## Files

| Path | Role |
| --- | --- |
| `src/halftone.js` | CMYK separation and four rotated screens |
| `src/scrub.js` | Scroll mapping, pacing, render loop |
| `src/frames.js` | Progressive loader, identical to proof 01 |
| `src/site.css` | Editorial print layout |
| `docs/NOTES.md` | Reasoning, measurements and the bugs found |

## Three things worth knowing

**A halftone is an area, not a brightness.**
Dot radius comes from `sqrt(value)`, because ink coverage is an area and area grows with the square of the radius.
Setting radius directly from the channel value makes every midtone roughly twice as dark as it should be.
This is the single most common way the effect is got wrong.

**The rotation angles are what make it read as print.**
Four grids at the same angle interfere into a visible moiré.
Offsetting them to 15, 75, 0 and 45 degrees scatters that interference into the rosette pattern visible on any magazine page under a loupe.
Yellow takes 0 degrees because it is the least visible ink and can afford the axis-aligned screen.

**Bigger cells buy back resolution.**
At a 5.2px screen ruling the effective resolution is roughly half proof 01's, so the source tier drops to 768x432.
That is why this proof is lighter than proof 01 despite carrying colour.

## Duplication, on purpose

`frames.js` is copied rather than shared.
Each proof is meant to be readable on its own, and a `../shared/` import would make both harder to follow for a saving of one file.

A real project would extract it.
A set of proofs should not.
