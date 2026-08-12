/*
 * layers.js - Finding the layers of a burger in a row of bytes.
 *
 * The page hangs an ingredient label off each layer of the stack while the stack
 * is in the air. The obvious way to build that is to scrub to a nice frame, note
 * where the four layers sit, and hard-code four percentages. It works, it takes
 * ten minutes, and it is wrong for every frame except the one you looked at:
 * across this clip the crown travels from 35% of frame height to 15% and back to
 * 28%, and a label pinned at either end spends most of the passage pointing at
 * air.
 *
 * So the layers are measured instead, out of `rowProbe` in the manifest: 104
 * bytes per frame, each the mean luminance of one horizontal band of the frame.
 * See tools/extract-frames.sh for why it is a mean and why the 9x5 grid the
 * earlier studies use cannot answer this question.
 *
 * The whole detector is one pass and a threshold. It is short because the
 * measurement was chosen to make it short.
 */

/*
 * A band belongs to the subject if it reads at least this fraction of the
 * frame's own brightest band.
 *
 * Relative rather than absolute, because the clip's exposure is not constant -
 * the film opens on a lit sheet of paper and closes on a matte black box, and
 * the peak band value runs from 70 to 120 across it. An absolute cut calibrated
 * on the middle of the clip finds five layers at one end and one at the other.
 *
 * 0.26 is not a taste call. Below 0.22 the vignette in the corners of the frame
 * joins the subject and the four layers fuse into one; above 0.30 the garnish
 * breaks into its own onion and pickle components on some frames and not others,
 * and a label that exists for eleven frames in the middle of a scrub is worse
 * than no label. Between those two the read is stable, and 0.26 sits in the
 * middle of the stable band rather than on the edge of it.
 */
const THRESHOLD = 0.26;

/* A run of one band is a highlight, not a layer. Two is 8 source rows. */
const MIN_BANDS = 2;

/* How many layers this page has copy for. The detector does not know or care;
   `solve` uses it to find the passage where the film agrees with the page. */
export const LAYER_COUNT = 4;

export class LayerProbe {
  constructor(manifest) {
    this.rows = manifest.rowProbeRows || 0;
    this.count = manifest.frameCount;
    this.available = this.rows > 0 && Array.isArray(manifest.rowProbe)
      && manifest.rowProbe.length === this.count;

    /* Decoded once. 180 x 104 bytes is 19 KB resident, and doing it lazily
       would mean doing it during a scroll. */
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
   * extent. The two differ by up to 4% of frame height on the garnish, which is
   * bright at its onion and dim at its pickle, and the centroid is the one that
   * looks like it is pointing at the thing.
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
   * The passage of the film in which the page's four labels are true.
   *
   * Not a range someone scrubbed to and wrote down. The longest unbroken run of
   * frames in which the detector finds exactly LAYER_COUNT layers, which on this
   * clip is frames 55 to 106 of 180 - it begins when the sheet of paper the
   * burger was sitting on slides out of shot and stops reading as a fifth layer,
   * and it ends when the lid of the box rises into the bottom of the frame and
   * becomes one.
   *
   * Both of those boundaries are things that happen in the film. Neither is a
   * number this file would have guessed right.
   *
   * Outside the run the labels are not shown. That is the honest behaviour and
   * it is also the only available one: a label set that stays up while the film
   * shows three layers is a page captioning something that is not there.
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
    /* Materialise the track so the scroll handler never runs the detector. */
    const track = [];
    for (let f = best.from; f <= best.to; f++) track.push(this.bands(f));
    return { from: best.from, to: best.to, track };
  }
}

/*
 * The brand colour, read off the food.
 *
 * Every other page in this repo declares its accent. This one is a burger
 * advertisement, and the one thing an advertiser will not let a page get wrong
 * is whether the orange matches the product. So it is not declared: a frame is
 * decoded to a 96-wide thumbnail, every pixel that is actually a colour rather
 * than a shadow or a specular is collected, and the median hue of that
 * population becomes --accent.
 *
 * The median, not the mean. Hue is an angle, so a mean is meaningless across the
 * wrap, and this frame has a red ketchup population and a yellow fries
 * population whose average is neither of them. The median lands inside a real
 * population by construction.
 *
 * Saturation and lightness are not taken from the film. They are set to fixed
 * values that keep the result usable as an interface colour - the accent carries
 * button labels and a focus ring, and the film's own median lightness has no
 * opinion about the 4.5:1 the button needs against black. Only the hue is
 * evidence; the rest is typography.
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
    /* A tainted canvas. Opening the page from file:// in some browsers does
       this. The declared accent is already the answer this would have given. */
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
