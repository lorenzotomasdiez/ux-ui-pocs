/*
 * reel.js - One pinned section, three acts, 168 frames.
 *
 * The structure is study 07's and the argument for it has not changed: three
 * sticky sections put a visible cut at every boundary, so the film runs once,
 * continuously, and the acts are copy that fades across it at frame numbers.
 *
 * What changed is everything the copy sits on.
 *
 * Study 07's film is a burger against a matte black studio wall, and its layout
 * problem was solved by geometry: the subject occupied a measured band in the
 * middle of the frame, so the stage stepped sideways and the copy stood on the
 * page's own black. That move is not available here. This film is shot in a
 * restaurant, the burger sits on a sheet of paper that runs wall to wall along
 * the bottom of the frame, and the wall behind it has lights on it. Measured on
 * the peak grid, there is no rectangle anywhere in this picture, at any point in
 * the clip, large enough to hold a headline and dark enough to hold white type.
 *
 * So the stage does not step aside in this study. It stays full bleed for all
 * three acts and the page buys its legibility with a scrim whose opacity is
 * computed, per act, from the brightest pixel the copy will ever cover.
 */

import { LayerProbe, PeakGrid, accentFrom } from './layers.js';
import { Surface } from './draw.js';

export const DURATION = 8.4;
export const FRAME_ASPECT = 1024 / 576;

/*
 * The acts, in frame numbers, cut on what the picture is doing:
 *
 *   hero    the burger is whole on the paper, the room out of focus behind it
 *   stack   it is in the air in four pieces with the cheese hanging free
 *   combo   it is boxed, with the fries and the bottle
 *
 * `rect` is the region of the pin that act's copy covers, normalised, and it is
 * not decoration: it is the rectangle the scrim is measured over. Getting it
 * wrong in the generous direction costs a slightly darker scrim; getting it
 * wrong in the tight direction ships type over a highlight nobody measured.
 * These are the columns the CSS actually lays the copy out in, plus a band.
 */
const ACTS = [
  { name: 'hero',  from: -1,  in: 0,   out: 26,  until: 42,
    rect: { x: 0, y: 0.10, w: 0.40, h: 0.85 } },
  /*
   * The stack act carries a second block of type: the four ingredient labels,
   * in a rail down the right-hand side. They get their own rectangle and their
   * own scrim, because they are 12px captions rather than a 64px headline and
   * because the region they stand in is a different one - the bottom label sits
   * at 88% of frame height, which on this clip is directly on the sheet of
   * paper. A single scrim sized for the headline column would leave that label
   * white on white.
   */
  { name: 'stack', from: 32,  in: 46,  out: 86,  until: 100,
    rect: { x: 0, y: 0.05, w: 0.34, h: 0.60 },
    railRect: { x: 0.68, y: 0.05, w: 0.32, h: 0.95 } },
  { name: 'combo', from: 106, in: 128, out: 167, until: 168,
    rect: { x: 0.60, y: 0.10, w: 0.40, h: 0.85 } },
];

/*
 * Stage choreography: [frame, scale].
 *
 * One column instead of study 07's two, because there is no horizontal offset
 * in this study and adding a column of zeroes would imply there could be. The
 * film is full bleed throughout and the only movement is a slow push in, from
 * 1.00 at the hero to 1.06 at the packshot, which exists so the reel does not
 * end on a still.
 *
 * Even that is bounded by measurement rather than taste. At the packshot the
 * box and the bottle span 17.0% to 70.2% of frame width and reach 84.6% of its
 * height, so a 6% push crops background and nothing else. A 15% push would
 * start taking the corner off the box.
 */
const STAGE_KEYS = [
  [0, 1.00],
  [90, 1.00],
  [167, 1.06],
];

/* Damping. Same constants as studies 04 through 07. */
const SMOOTHING = 0.24;
const EPSILON = 0.002;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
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

  const narrow = window.matchMedia('(max-width: 899px)');
  const placeLabels = () => {
    const home = narrow.matches ? labelList : stage;
    if (!home) return;
    for (const el of labelEls) if (el.parentElement !== home) home.append(el);
  };
  placeLabels();

  const surface = new Surface(canvas, FRAME_ASPECT);
  const probe = new LayerProbe(manifest);
  const grid = new PeakGrid(manifest);
  const solved = probe.solve(labelEls.length);

  /*
   * Size every act's scrim, once, at mount.
   *
   * Nothing here depends on the viewport, because the rectangles are in frame
   * space and the stage is full bleed at unit scale for the whole of the two
   * acts that carry a long copy column. The push-in at the packshot moves the
   * frame under the copy by up to 3% of its width, which is inside the grid's
   * own cell size of 11%, so it cannot change which cell is queried.
   */
  const scrims = [];
  for (const act of ACTS) {
    const el = actEls.get(act.name);
    const found = grid.scrimFor(act.rect, act.from, act.until);
    if (found && el) el.style.setProperty('--scrim', found.alpha.toFixed(3));
    scrims.push({ name: act.name, ...found });
    if (!act.railRect) continue;
    const rail = grid.scrimFor(act.railRect, act.from, act.until);
    if (rail) stage.style.setProperty('--scrim-rail', rail.alpha.toFixed(3));
    scrims.push({ name: `${act.name} rail`, ...rail });
  }

  const exposure = (manifest.exposure || []).map((h) => parseInt(h, 16) / 255);
  const lo = exposure.length ? Math.min(...exposure) : 0;
  const hi = exposure.length ? Math.max(...exposure) : 1;
  const lit = (f) => (hi - lo < 1e-6 ? 0 : clamp01((exposure[f] - lo) / (hi - lo)));

  /*
   * The film's own background, for the letterbox, taken as the darker of the
   * two plate samples recorded for the frame.
   *
   * On study 07's clip both samples were always near black and this was close
   * to a formality. Here they run from #060a07 to #8f9894, because on some
   * frames the bottom-left corner of the picture IS the sheet of paper. Taking
   * the darker of the two is doing real work: the alternative fills the
   * letterbox with a light grey that no part of the page shares.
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
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.inert = o < 0.5;
    }
  };

  const syncLabels = (frame) => {
    if (!solved) return;
    const o = envelope(frame, solved.from - 0.001, solved.from + 5,
      solved.to - 5, solved.to + 0.001);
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
        .map((b, n) => `  ${String(n + 1).padStart(2, '0')}  y ${(b.centre * 100).toFixed(1)}%`
          + `  span ${((b.bottom - b.top) * 100).toFixed(1)}%`)
        .join('\n')
      : '  no four-layer read on this frame';
    const s = scrims.find((x) => x.name === 'stack');
    const text = `frame ${String(frame + 1).padStart(3, '0')} / ${sequence.count}   `
      + `t ${seconds.toFixed(2)}s\n${rows}\n`
      + `  scrim ${(s.alpha * 100).toFixed(0)}%  peak ${s.peak}  `
      + `${s.bare.toFixed(1)}:1 -> ${s.after.toFixed(1)}:1`;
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
      stage.style.setProperty('--stage-scale', keyed(frame, STAGE_KEYS, 1).toFixed(4));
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

  narrow.addEventListener('change', () => {
    placeLabels();
    lastFrame = -1;
    dirty = true;
  });

  return {
    probe,
    grid,
    solved,
    scrims,
    redraw: () => { dirty = true; lastFrame = -1; },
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
