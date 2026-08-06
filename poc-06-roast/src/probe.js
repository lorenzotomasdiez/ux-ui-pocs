/*
 * probe.js - The film's light, as a number the page can reason about.
 *
 * Every study in this set has had to answer the same question: how do you put
 * type on a moving image and keep it readable. The first five all answered it
 * by CHANGING SOMETHING - a shadow pool under the words, a paper panel behind
 * them, a frosted plate, a dimmed surround, and finally proof 05's refusal to
 * overlap at all.
 *
 * All five are compositional answers to what is really a measurement problem.
 * A frame is not uniformly bright. It has dark parts. If you knew where they
 * were you would not need a device, you would just put the words there.
 *
 * The extractor now writes a coarse luminance grid for every frame into the
 * manifest, so the page does know. This module decodes it and answers two
 * questions:
 *
 *   How bright does this region of this frame get?  -> peak()
 *   Where can this block of type live?               -> solve()
 *
 * The whole probe for a 120-frame sequence is 32 KB of hex, less than one of
 * its frames.
 *
 * ---
 *
 * EVERY CELL IS A MAXIMUM, NOT AN AVERAGE, and that distinction is the single
 * most important thing in this file.
 *
 * The first version averaged, which is the obvious reduction and is wrong for
 * this question. An 80x80 cell is 6400 pixels. A five-pixel specular streak at
 * 240 inside a field of 40 averages to 40.15. The probe says "dark, put type
 * here" and the reader gets white type sitting on a highlight.
 *
 * It shipped that way. The later beats were certified at 9:1 by the averaged
 * probe and measured 1.1:1 against actual decoded pixels, and it survived a
 * full screenshot review because the failing region was the part of the block
 * the text did not happen to cover. Across this clip the average understates
 * the true peak by 52 per cell on average and by as much as 217.
 *
 * A maximum has the opposite failure: it condemns a slot because of one bright
 * pixel in a corner nothing will cover. That direction is safe, so it is the
 * one to be wrong in.
 *
 * ---
 *
 * The remaining limits, both in the safe direction.
 *
 * The values are BT.601 luma, which is what ffmpeg's `format=gray` produces,
 * and not WCAG relative luminance. They differ on saturated colour. The one
 * saturated thing in this film is a warm key light, and 601 weights red more
 * heavily than luminance does, so a warm highlight measures brighter here than
 * it truly is.
 *
 * The dilation cascade that computes the maximum samples a window very slightly
 * larger than the cell at the grid edges, so a cell can over-report by up to 79
 * in 255. It under-reports by at most 1, verified against a brute-force
 * per-cell maximum over all 16,200 cells. See docs/NOTES.md.
 */

/* sRGB transfer, inverted. Needed because contrast is a ratio of LINEAR light
   and the probe, like every 8-bit image, is gamma encoded. Averaging or
   thresholding the encoded values directly is the mistake proof 05 made once
   already, in its type-flip threshold. */
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/* Relative luminance of a gamma-encoded neutral, 0-255 in, 0-1 out. */
export const lumaOf = (g) => toLinear(g / 255);

/* WCAG contrast between a foreground of known linear luminance and a probe
   cell. The type is always the lighter of the two on this page. */
export const contrastWith = (foreLuma, cell) =>
  (foreLuma + 0.05) / (lumaOf(cell) + 0.05);

/* #f5f5f7, the page's type colour. */
export const TYPE_LUMA = 0.9;

export class LightProbe {
  constructor({ probe, probeCols, probeRows, exposure = [] }) {
    this.cols = probeCols;
    this.rows = probeRows;
    this.stride = probeCols * probeRows;
    this.count = probe.length;
    this.cells = new Uint8Array(this.count * this.stride);
    for (let f = 0; f < this.count; f++) {
      const hex = probe[f];
      for (let i = 0; i < this.stride; i++) {
        this.cells[f * this.stride + i] = parseInt(hex.substr(i * 2, 2), 16);
      }
    }
    /* Mean frame luminance, measured separately by the extractor. It cannot be
       derived from the grid above, because the mean of a set of local maxima is
       not the mean of anything: it answers neither "how bright does it get" nor
       "how lit is the room". One byte per frame is cheaper than being wrong. */
    this.exposures = Uint8Array.from(exposure.map((h) => parseInt(h, 16) || 0));
  }

  cell(frame, col, row) {
    return this.cells[frame * this.stride + row * this.cols + col];
  }

  /*
   * The brightest pixel anywhere inside a slot, for one frame.
   *
   * Slots are given in cells so a region measured here maps to a whole number
   * of cells in both directions, which is why the grid is square-celled: a
   * maximum over a partial cell is not something this representation can
   * answer, and rounding a slot outward to cover one would silently change what
   * was certified.
   */
  peak(frame, { col, row, w, h }) {
    let max = 0;
    for (let r = row; r < row + h; r++) {
      for (let c = col; c < col + w; c++) {
        const v = this.cell(frame, c, r);
        if (v > max) max = v;
      }
    }
    return max;
  }

  /* Mean luminance of a whole frame, 0-1. Drives the page's ambient. */
  exposure(frame) {
    return (this.exposures[frame] || 0) / 255;
  }

  /*
   * Score every candidate slot across a range of frames and rank them.
   *
   * The score is the worst single cell any of those frames puts under the
   * block. Not the mean over the range, and not the mean over the block: a
   * beat is on screen for its whole range, and the reader is looking at the
   * words during all of it. A slot that is beautiful for ninety frames and
   * unreadable for six is an unreadable slot.
   *
   * This is deliberately more conservative than the eye would be. That is the
   * point of doing it with a machine.
   */
  solve(slots, from, to, { foreLuma = TYPE_LUMA } = {}) {
    const lo = Math.max(0, Math.min(from, to));
    const hi = Math.min(this.count - 1, Math.max(from, to));
    const scored = slots.map((slot) => {
      let worst = 0;
      let worstFrame = lo;
      for (let f = lo; f <= hi; f++) {
        const max = this.peak(f, slot);
        if (max > worst) { worst = max; worstFrame = f; }
      }
      return { slot, worst, worstFrame, ratio: contrastWith(foreLuma, worst) };
    });
    scored.sort((a, b) => a.worst - b.worst);
    return scored;
  }
}

/*
 * The accent colour, read out of the film's own light.
 *
 * The rule is: the HUE is measured, the BRIGHTNESS is chosen. A page cannot let
 * a measured colour set its own luminance, because the thing being measured
 * here runs from near-black to near-white inside five seconds and an accent
 * that did that would be invisible for the first second and glaring at the
 * bloom. So the sample is linearised, scaled to a fixed target luminance, and
 * re-encoded. Its chromaticity survives; its exposure does not.
 *
 * Which sample, though, took two tries.
 *
 * The first version read `platesTop` per frame, on the reasoning that the top
 * left corner is where the key light enters. It produced mud - a run of
 * pinkish tans around #bc9587 - for two compounding reasons. That corner is
 * lit WALL rather than the lamp, so it is already a surface colour multiplied
 * by a light colour, and at the bloom it clips to near-neutral #e6e4ce, so the
 * brightest moment in the film is also its least chromatic one. Scaling a
 * blown-out sample down does not recover the colour that was clipped out of it.
 *
 * The second version reads the whole clip and keeps the single most saturated
 * plate sample of the 240 taken. In this film that is the lit floor near the
 * end, #9d7c5a, and the choice is not arbitrary: measuring the mean
 * chromaticity of every lit pixel in the clip gives hue 31 degrees at
 * saturation 0.29, and the floor sample sits at hue 30 with saturation 0.43.
 * It is the same colour as the film's overall cast, just the least diluted
 * instance of it. Taking the maximum rather than the mean avoids averaging in
 * the matte black bag, which is neutral by construction and drags any mean
 * toward gray.
 *
 * One derivation, one colour, held for the whole page. Proof 05 varied its
 * accent per frame because its ground varied per frame. This page's ground
 * does not, and a colour that shifts under the reader for no reason they can
 * see is a fault rather than an effect.
 */
const CHANNEL = [0.2126, 0.7152, 0.0722];

const unhex = (hex) => [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16));

const enhex = (lin) =>
  `#${lin
    .map((v) => {
      const s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(1, s)) * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;

/* HSV saturation: how far the sample is from neutral, independent of exposure.
   The right measure here precisely because exposure is about to be discarded. */
const saturation = (rgb) => {
  const max = Math.max(...rgb);
  return max === 0 ? 0 : (max - Math.min(...rgb)) / max;
};

export function accentFrom(samples, target = 0.34) {
  let best = null;
  let bestSat = 0;
  for (const hex of samples) {
    const rgb = unhex(hex);
    const s = saturation(rgb);
    /* Ignore samples too dark to have a trustworthy hue. Quantisation error is
       a larger fraction of a channel at value 12 than at value 157. */
    if (Math.max(...rgb) < 48) continue;
    if (s > bestSat) { bestSat = s; best = rgb; }
  }
  if (!best) return { hex: null, source: null, saturation: 0 };

  const lin = best.map((v) => toLinear(v / 255));
  const L = CHANNEL.reduce((a, k, i) => a + k * lin[i], 0);
  const scaled = lin.map((v) => Math.min(1, (v * target) / L));
  return {
    hex: enhex(scaled),
    source: enhex(lin),
    saturation: bestSat,
  };
}
