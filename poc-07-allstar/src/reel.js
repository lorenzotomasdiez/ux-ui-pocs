/*
 * reel.js - One pinned section, three acts, 180 frames.
 *
 * The scrub is the mechanism every study in this repo shares: a tall spacer, a
 * sticky pin, scroll offset mapped to frame index, critically damped so a
 * trackpad flick does not judder. That part is settled and this file does not
 * relitigate it.
 *
 * What is different here is that there is only ONE pinned section for the whole
 * story. The obvious build for a page with a hero, a teardown and a packshot is
 * three sections with three sticky canvases, and it produces a visible seam at
 * every boundary: the burger is at frame 60 at the bottom of section two and at
 * frame 0 at the top of section three, and no amount of easing hides a cut.
 *
 * So the film runs once, continuously, from the first pixel of the page to the
 * last frame of the box, and the three acts are copy that fades across it at
 * frame numbers. Nothing is ever remounted, nothing seeks, and the burger never
 * jumps. The cost is that the acts cannot be authored as independent sections,
 * which is a real constraint on the copy and the reason the act table below is
 * the layout.
 */

import { LayerProbe, accentFrom } from './layers.js';
import { Surface } from './draw.js';

export const DURATION = 15.041667;
export const FRAME_ASPECT = 752 / 416;

/*
 * The acts, in frame numbers rather than scroll percentages.
 *
 * Frames, because the boundaries are events in the film and the film is the
 * only thing on this page that does not change with the viewport. A percentage
 * would have to be re-derived every time the reel's height changed; a frame
 * number is correct on a phone and on a 6K display and after the spacer is
 * retuned.
 *
 * The values are cut on what the picture is doing:
 *
 *   hero    the burger is whole and sitting on the paper
 *   stack   it is in the air and coming apart
 *   combo   it is back together and in the box, with the fries and the bottle
 *
 * `in` and `out` are the frames at which the copy reaches and leaves full
 * opacity. The overlap between hero-out and stack-in is deliberate: the two
 * blocks are at opposite ends of the pin and a hard handover reads as a glitch.
 */
const ACTS = [
  { name: 'hero',  from: -1,  in: 0,   out: 30,  until: 48 },
  { name: 'stack', from: 38,  in: 54,  out: 104, until: 118 },
  { name: 'combo', from: 118, in: 140, out: 179, until: 180 },
];

/*
 * Stage choreography: [frame, scale, x offset as a percentage of stage width].
 *
 * The sizes and the easing are art direction, unlike the layer positions. What
 * is NOT art direction is which acts get an offset and which do not, because
 * that follows from how much of the frame the subject occupies, measured at 94
 * columns across each act's own frames:
 *
 *   hero    the burger fills 25.5% to 69.1% of frame width
 *   stack   30.9% to 69.1%
 *   combo   8.5% to 89.4%
 *
 * The stack has 31% of the frame clear on the left and 31% clear on the right,
 * which is a column for the title and a column for the labels, so it stays
 * centred at full size. The hero and the combo do not have room for their copy
 * beside a full-width frame, so the film steps aside: right for the hero, whose
 * subject sits slightly left of centre, and left for the combo, where the box
 * and the bottle run almost wall to wall and the only way to open a column is
 * to make the picture smaller.
 *
 * The alternative for the combo was to put the copy above the box, in the 17.3%
 * of frame height the probe says is clear. On a 900px window that is 130 pixels
 * between the nav and the lid, for a headline, a paragraph, a price and a
 * button. Measuring it is what made it obvious it would not fit.
 */
const WIDE_KEYS = [
  [0, 0.82, 13],
  [46, 1.00, 0],
  [116, 1.00, 0],
  /* The combo's pair is not free: the stage may not be pushed so far that its
     own left edge crosses the viewport's, or the fries get cut off by the
     window instead of by a composition. At 0.72 the stage is 1037px wide on a
     1440px pin and a 13% step leaves it 15px clear of the edge. */
  [146, 0.72, -13],
  [179, 0.72, -13],
];

/*
 * The same choreography for a phone, and it runs the other way: the stage is
 * scaled UP rather than down, and never sidesteps.
 *
 * A 1.81:1 film in a 390px viewport is a 216px strip in the middle of an 844px
 * screen, which is a thumbnail of the thing the page is about. There is room to
 * fix that, and the probe says exactly how much: through the stack passage the
 * subject occupies the middle 38% of frame width, so the frame can be blown up
 * to 1.4x and bled off both sides of the screen before the crop reaches the
 * food. The picture goes from 216px tall to 302px and nothing is lost.
 *
 * The packshot cannot take the same treatment, because there the box and the
 * bottle run from 8.5% to 89.4% and there is nothing spare to crop. It goes the
 * other way instead, down to 0.88, which buys the copy below it the 330px it
 * needs for a headline, a price and a button.
 *
 * So the phone is not a smaller version of the desktop layout. It is the same
 * three compositions solved against a different aspect ratio, using the same
 * measurements.
 */
const NARROW_KEYS = [
  [0, 1.20, 0],
  [46, 1.40, 0],
  [116, 1.40, 0],
  [146, 0.88, 0],
  [179, 0.88, 0],
];

/* Damping. Same constants as studies 04 through 06. */
const SMOOTHING = 0.24;
const EPSILON = 0.002;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
/* Smoothstep on the fades. A linear opacity ramp on a large block of type
   reads as a light being switched, not as a dissolve. */
const ease = (t) => t * t * (3 - 2 * t);

/* Ramp up over [a,b], hold, ramp down over [c,d]. */
function envelope(x, a, b, c, d) {
  if (x <= a || x >= d) return 0;
  if (x < b) return ease((x - a) / (b - a));
  if (x <= c) return 1;
  return ease((d - x) / (d - c));
}

function keyed(frame, keys, index) {
  if (frame <= keys[0][0]) return keys[0][index];
  for (let i = 1; i < keys.length; i++) {
    if (frame <= keys[i][0]) {
      const [f0] = keys[i - 1];
      const [f1] = keys[i];
      return mix(keys[i - 1][index], keys[i][index], ease((frame - f0) / (f1 - f0)));
    }
  }
  return keys[keys.length - 1][index];
}

export function mountReel({ manifest, sequence, root = document }) {
  const section = root.querySelector('[data-reel]');
  const pin = root.querySelector('[data-pin]');
  const stage = root.querySelector('[data-stage]');
  const canvas = root.querySelector('[data-canvas]');
  const meter = root.querySelector('[data-meter]');
  const actEls = new Map(
    [...root.querySelectorAll('[data-act]')].map((el) => [el.dataset.act, el]),
  );
  const labelEls = [...root.querySelectorAll('[data-layer]')]
    .sort((a, b) => Number(a.dataset.layer) - Number(b.dataset.layer));

  const labelList = root.querySelector('[data-layer-list]');

  /*
   * Where the labels live is a function of how wide the picture is, and it is
   * one of two places rather than one place styled two ways: in the frame,
   * hanging off the layer they name, or under the frame as a plain numbered
   * list. Below 900px the empty right-hand fifth of the picture is narrower
   * than the word "cheddar", so there is no third option.
   *
   * The elements are moved rather than duplicated. A hidden second copy of four
   * captions is four strings to keep in step with the first copy forever, and
   * on this page it would also be four extra nodes for a screen reader to read
   * out twice.
   */
  const narrow = window.matchMedia('(max-width: 899px)');
  const placeLabels = () => {
    const home = narrow.matches ? labelList : stage;
    if (!home) return;
    for (const el of labelEls) if (el.parentElement !== home) home.append(el);
  };
  placeLabels();

  const surface = new Surface(canvas, FRAME_ASPECT);
  const probe = new LayerProbe(manifest);
  const solved = probe.solve(labelEls.length);

  /*
   * Exposure, normalised against the clip's own extremes. Used only to breathe
   * a warm bloom behind the stage: the film is the light source in this room
   * and the page carries a little of it, at an amplitude small enough that
   * nobody notices it happening.
   */
  const exposure = (manifest.exposure || []).map((h) => parseInt(h, 16) / 255);
  const lo = exposure.length ? Math.min(...exposure) : 0;
  const hi = exposure.length ? Math.max(...exposure) : 1;
  const lit = (f) => (hi - lo < 1e-6 ? 0 : clamp01((exposure[f] - lo) / (hi - lo)));

  /*
   * The film's own background, for the letterbox, taken as the darker of the
   * two plate samples the extractor recorded for the frame. The darker one
   * because the seam that shows is always the light one: a letterbox two levels
   * brighter than the frame's edge draws a visible rectangle around the film,
   * and two levels darker draws nothing at all.
   */
  const grounds = (manifest.platesTop || []).map((top, i) => {
    const bottom = (manifest.platesBottom || [])[i] || top;
    const sum = (hex) => parseInt(hex.slice(1, 3), 16)
      + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    return sum(bottom) < sum(top) ? bottom : top;
  });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = 0;
  let current = 0;
  let dirty = true;
  let lastMeter = '';
  let lastFrame = -1;

  const onScroll = () => {
    const rect = section.getBoundingClientRect();
    const span = section.offsetHeight - window.innerHeight;
    target = span > 0 ? clamp01(-rect.top / span) : 0;
  };

  const syncActs = (frame) => {
    for (const act of ACTS) {
      const el = actEls.get(act.name);
      if (!el) continue;
      const o = envelope(frame, act.from, act.in, act.out, act.until + 0.001);
      el.style.opacity = o.toFixed(3);
      /* Faded-out copy still takes hit-tests and still gets a tab stop.
         Three overlapping acts of it is three invisible link traps. */
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.inert = o < 0.5;
    }
  };

  /*
   * Hang each label off its layer.
   *
   * `top` is the measured centroid of that layer in the current frame, as a
   * percentage of frame height, and the stage element is sized to the film's
   * exact aspect ratio precisely so that a percentage of the stage IS a
   * percentage of the frame. If the stage were a loose box with the film
   * letterboxed inside it, every one of these numbers would be wrong by half
   * the letterbox.
   */
  const syncLabels = (frame) => {
    if (!solved) return;
    const o = envelope(frame, solved.from - 0.001, solved.from + 6,
      solved.to - 6, solved.to + 0.001);
    stage.style.setProperty('--labels', o.toFixed(3));
    if (o === 0) return;
    const i = Math.max(0, Math.min(solved.track.length - 1, Math.round(frame) - solved.from));
    const bands = solved.track[i];
    labelEls.forEach((el, n) => {
      const band = bands[n];
      if (!band) return;
      el.style.top = `${(band.centre * 100).toFixed(2)}%`;
    });
  };

  const syncMeter = (frame) => {
    if (!meter) return;
    const seconds = (frame / (sequence.count - 1)) * DURATION;
    const rows = solved && frame >= solved.from && frame <= solved.to
      ? solved.track[Math.round(frame) - solved.from]
        .map((b, n) => `  ${String(n + 1).padStart(2, '0')}  y ${(b.centre * 100).toFixed(1)}%` +
          `  span ${((b.bottom - b.top) * 100).toFixed(1)}%`)
        .join('\n')
      : '  no four-layer read on this frame';
    const text = `frame ${String(frame + 1).padStart(3, '0')} / ${sequence.count}   `
      + `t ${seconds.toFixed(2)}s\n${rows}`;
    if (text === lastMeter) return;
    lastMeter = text;
    meter.textContent = text;
  };

  const draw = () => {
    const frame = Math.round(current * (sequence.count - 1));
    surface.paint(sequence.get(frame), grounds[frame] || '#0a0a0a');
    if (frame !== lastFrame) {
      lastFrame = frame;
      syncActs(frame);
      syncLabels(frame);
      syncMeter(frame);
      pin.style.setProperty('--lit', lit(frame).toFixed(3));
      /* The transform lives on the element, not on the pixels. */
      const keys = narrow.matches ? NARROW_KEYS : WIDE_KEYS;
      stage.style.setProperty('--stage-scale', keyed(frame, keys, 1).toFixed(4));
      stage.style.setProperty('--stage-x', `${keyed(frame, keys, 2).toFixed(2)}%`);
    }
  };

  const tick = () => {
    if (reduceMotion) {
      if (current !== target) { current = target; dirty = true; }
    } else if (Math.abs(target - current) > EPSILON) {
      current = mix(current, target, SMOOTHING);
      dirty = true;
    } else if (current !== target) {
      current = target;
      dirty = true;
    }
    if (dirty) { draw(); dirty = false; }
    requestAnimationFrame(tick);
  };

  const onResize = () => {
    surface.resize();
    onScroll();
    dirty = true;
  };

  /* Crossing 900px changes where the labels live and which key table the stage
     is choreographed against, and neither of those is expressed in CSS, so the
     frame has to be re-derived rather than merely repainted. */
  narrow.addEventListener('change', () => {
    placeLabels();
    lastFrame = -1;
    dirty = true;
  });

  return {
    probe,
    solved,
    redraw: () => { dirty = true; lastFrame = -1; },
    /* The accent is read off a frame from the closing packshot, which is the
       only passage where the fries and the bun are both fully lit. Called after
       the sequence has loaded, because it needs decoded pixels. */
    paint(frameIndex = sequence.count - 10) {
      const found = accentFrom(sequence.get(frameIndex));
      if (found) root.documentElement.style.setProperty('--accent', found.hex);
      return found;
    },
    start() {
      surface.resize();
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
      requestAnimationFrame(tick);
    },
  };
}
