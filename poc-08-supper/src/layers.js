/*
 * layers.js - Two measurements the page cannot make up, on footage that fights
 * both of them.
 *
 * Study 07 built the first of these: find the layers of a burger in a row of
 * bytes, and hang an ingredient label off each one. That study's clip is a
 * burger in a black studio, and the detector is four lines long because the
 * material made it four lines long. Everything in the row that was not the
 * burger was worth nothing, so the mean of the row WAS the burger.
 *
 * This study's clip is the same burger in a restaurant. There is a lit bar
 * behind it with bokeh highlights in it, and the burger sits on a sheet of
 * crumpled white paper which is the brightest object in the frame. Two things
 * that were free in 07 are not free here, and both of them are in this file:
 *
 *   Finding the layers. A full-width row mean measures the room. See the note
 *   on the core below, and the longer version in tools/extract-frames.sh.
 *
 *   Standing type on the picture at all. Study 06 scored twenty-four candidate
 *   slots and moved the words to the darkest one. Study 07 moved the picture
 *   instead. Neither is available here: every region of this frame large enough
 *   to hold a headline contains a clipped highlight, and a commercial page with
 *   a menu in it cannot put its prices wherever the light allows. So the third
 *   answer, and the one an art director would have reached for first: measure
 *   how much scrim the type needs, and add exactly that much.
 */

/*
 * A band belongs to the subject if it reads at least this fraction of the
 * frame's own brightest band.
 *
 * 0.27, and it was swept rather than chosen. The four-layer read holds from
 * 0.24 to 0.30, giving frames 44-46 to 87 across that whole range, and 0.27 is
 * the middle of it. Above 0.30 single frames start dropping out of the middle
 * of the run and the window fragments; at 0.39 it is down to nineteen frames.
 *
 * Worth recording that this is a narrower tolerance than study 07's, which held
 * from 0.22 to 0.30 with no fragmentation anywhere inside it. A lit background
 * costs margin as well as effort.
 */
const THRESHOLD = 0.27;

/* A run of one band is a highlight, not a layer. Two is 6 source rows. */
const MIN_BANDS = 2;

/* How many layers this page has copy for. The detector does not know or care;
   `solve` uses it to find the passage where the film agrees with the page. */
export const LAYER_COUNT = 4;

export class LayerProbe {
  constructor(manifest) {
    this.rows = manifest.rowProbeRows || 0;
    /*
     * The fraction of frame width the probe was taken over. 1 means the whole
     * row, which is what study 07 shipped. This clip's manifest says 0.5.
     *
     * The page reads it but does not use it for anything except the disclosure
     * in its own spec table, because the probe is already reduced by the time
     * it arrives - the crop happened in ffmpeg, against the encoded frames.
     * It is here so that a reader of the manifest can tell that the numbers
     * describe the middle half of the picture rather than all of it.
     */
    this.core = manifest.rowProbeCore ?? 1;
    this.count = manifest.frameCount;
    this.available = this.rows > 0 && Array.isArray(manifest.rowProbe)
      && manifest.rowProbe.length === this.count;

    this.profiles = [];
    if (!this.available) return;
    for (const hex of manifest.rowProbe) {
      const band = new Uint8Array(this.rows);
      for (let i = 0; i < this.rows; i++) {
        band[i] = parseInt(hex.substr(i * 2, 2), 16);
      }
      this.profiles.push(band);
    }
  }

  /*
   * Every contiguous stretch of lit bands in one frame, top to bottom, in
   * normalised frame coordinates.
   *
   * `centre` is the luminance-weighted centroid rather than the midpoint of the
   * extent, which matters more on this clip than it did on 07's: the cheese
   * slice is bright at its crown and hangs in dim strings below it, and the
   * midpoint of its extent points at the strings.
   */
  bands(frame) {
    const p = this.profiles[frame];
    if (!p) return [];
    let peak = 0;
    for (let i = 0; i < this.rows; i++) if (p[i] > peak) peak = p[i];
    const cut = peak * THRESHOLD;

    const out = [];
    let start = -1;
    for (let i = 0; i <= this.rows; i++) {
      const lit = i < this.rows && p[i] >= cut;
      if (lit && start < 0) start = i;
      if (!lit && start >= 0) {
        const end = i - 1;
        if (end - start + 1 >= MIN_BANDS) {
          let mass = 0;
          let weighted = 0;
          for (let j = start; j <= end; j++) { mass += p[j]; weighted += p[j] * j; }
          out.push({
            top: start / this.rows,
            bottom: (end + 1) / this.rows,
            centre: (weighted / mass + 0.5) / this.rows,
          });
        }
        start = -1;
      }
    }
    return out;
  }

  /*
   * The passage of the film in which the page's four labels are true: the
   * longest unbroken run of frames in which the detector finds exactly
   * LAYER_COUNT layers. On this clip, frames 45 to 87 of 168.
   *
   * It begins where the cheese pulls clear of the patty and stops reading as
   * one mass with it, and it ends where the lid of the box rises into the
   * bottom of the frame and becomes a fifth. Outside it there are no labels.
   *
   * One thing this clip gives that 07's did not: the cheese gets its own label.
   * Study 07's notes record that its footage never separated cheese from patty
   * at any threshold, so the page merged them into one caption rather than
   * claim a layer the picture did not show. Here the slice floats clear on its
   * own strings for forty-three frames, so it gets a line.
   */
  solve(want = LAYER_COUNT) {
    if (!this.available) return null;
    let best = null;
    let run = null;
    for (let f = 0; f <= this.count; f++) {
      const ok = f < this.count && this.bands(f).length === want;
      if (ok) {
        if (run) run.to = f; else run = { from: f, to: f };
      } else if (run) {
        if (!best || run.to - run.from > best.to - best.from) best = run;
        run = null;
      }
    }
    if (!best) return null;
    const track = [];
    for (let f = best.from; f <= best.to; f++) track.push(this.bands(f));
    return { from: best.from, to: best.to, track };
  }
}

/* --- the scrim ---------------------------------------------------------- */

/*
 * White type needs 4.5:1 to pass AA. Against pure white that is the composited
 * grey the type sits on, which cannot exceed this value - solved once here by
 * walking the 8-bit sRGB ramp rather than by inverting the transfer function,
 * because the ramp is 256 entries long and being exactly right is cheap.
 */
const TYPE_LUMA = 1.0;
const AA = 4.5;

const linear = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const ratioOn = (v) => (TYPE_LUMA + 0.05) / (linear(v) + 0.05);

const CEILING = (() => {
  let cap = 0;
  for (let v = 0; v <= 255; v++) if (ratioOn(v) >= AA) cap = v;
  return cap;
})();

/*
 * The peak-luminance grid the extractor writes: nine columns by five rows, each
 * cell holding the BRIGHTEST pixel in it. Study 06 built it and argued at
 * length for the maximum over the average, and that argument is why it can be
 * used for this: one clipped specular under one glyph ruins a line of type, and
 * a cell that averages 60 while containing a 255 is a cell that lies.
 */
export class PeakGrid {
  constructor(manifest) {
    this.cols = manifest.probeCols || 0;
    this.rows = manifest.probeRows || 0;
    this.count = manifest.frameCount;
    this.available = this.cols > 0 && Array.isArray(manifest.probe)
      && manifest.probe.length === this.count;
    this.cells = [];
    if (!this.available) return;
    for (const hex of manifest.probe) {
      const n = this.cols * this.rows;
      const cell = new Uint8Array(n);
      for (let i = 0; i < n; i++) cell[i] = parseInt(hex.substr(i * 2, 2), 16);
      this.cells.push(cell);
    }
  }

  /* Brightest pixel anywhere in a normalised rectangle, over a frame range. */
  peak(rect, from, to) {
    if (!this.available) return null;
    const c0 = Math.max(0, Math.floor(rect.x * this.cols));
    const c1 = Math.min(this.cols - 1, Math.ceil((rect.x + rect.w) * this.cols) - 1);
    const r0 = Math.max(0, Math.floor(rect.y * this.rows));
    const r1 = Math.min(this.rows - 1, Math.ceil((rect.y + rect.h) * this.rows) - 1);
    let max = 0;
    let worst = from;
    for (let f = Math.max(0, from); f <= Math.min(this.count - 1, to); f++) {
      const cell = this.cells[f];
      for (let y = r0; y <= r1; y++) {
        for (let x = c0; x <= c1; x++) {
          const v = cell[y * this.cols + x];
          if (v > max) { max = v; worst = f; }
        }
      }
    }
    return { peak: max, worstFrame: worst, bare: ratioOn(max) };
  }

  /*
   * How much black a block of copy needs behind it, as an alpha in 0..1.
   *
   * The scrim composites over the picture, so a pixel at `peak` becomes
   * peak * (1 - a), and the requirement is that the result lands at or below
   * the AA ceiling. Rearranged, a = 1 - ceiling / peak, and if the region is
   * already dark enough the answer is zero and the page adds nothing.
   *
   * The result on this footage is worth stating plainly, because it is the
   * finding rather than a detail: every region large enough to hold a headline,
   * in every act, contains at least one pixel at 255. The paper the burger sits
   * on is clipped white; so is the shoulder of the bottle; so are half the
   * bokeh highlights along the bar. There is no dark corner to move the words
   * to, which is why this study does not try.
   */
  scrimFor(rect, from, to) {
    const found = this.peak(rect, from, to);
    if (!found) return null;
    const alpha = found.peak > CEILING ? 1 - CEILING / found.peak : 0;
    return {
      ...found,
      alpha,
      ceiling: CEILING,
      after: ratioOn(Math.round(found.peak * (1 - alpha))),
    };
  }
}

/* --- the accent --------------------------------------------------------- */

/*
 * The brand colour, read off the food. Carried unchanged from study 07, and it
 * is worth noting what happened when it ran on completely different footage:
 * study 07's clip returns hue 31.1 and this one returns hue 31.7. Two clips
 * from two generators, two lighting setups, two backgrounds, and the median hue
 * of the food is the same colour to within a degree.
 *
 * That is not a coincidence and it is the argument for deriving it. A cooked
 * bun and melted cheddar are that hue. A person picking a burger brand's orange
 * out of a swatch book is guessing at a number the food already knows.
 */
const ACCENT_S = 0.82;
const ACCENT_L = 0.50;

export function accentFrom(bitmap) {
  if (!bitmap) return null;
  const w = 96;
  const h = Math.max(1, Math.round((bitmap.height / bitmap.width) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);

  let data;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    /* A tainted canvas. The declared accent is already this derivation's
       answer, so the page keeps it. */
    return null;
  }

  const hues = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta < 1e-6) continue;
    const l = (max + min) / 2;
    const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    /* Shadows have unreliable hue and highlights have none. */
    if (s < 0.35 || l < 0.25 || l > 0.75) continue;
    let hue;
    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hues.push(hue * 60);
  }
  if (hues.length < 64) return null;
  hues.sort((a, b) => a - b);
  const hue = hues[hues.length >> 1];
  return { hex: hslHex(hue, ACCENT_S, ACCENT_L), hue, samples: hues.length };
}

function hslHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0]
    : h < 120 ? [x, c, 0]
    : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c]
    : h < 300 ? [x, 0, c]
    : [c, 0, x];
  const byte = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}
