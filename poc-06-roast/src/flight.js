/*
 * flight.js - The scrub, and the type that stands in its shadow.
 *
 * The scrub itself is the same mechanism as every other proof in this set: a
 * tall spacer, a sticky pin, scroll position mapped to frame index, critically
 * damped so a trackpad flick does not judder. That part is solved and is not
 * what this file is about.
 *
 * What is new is that nothing here decides where the words go. The slots are
 * declared as geometry, the beats are declared as frame ranges and prose, and
 * the pairing between them is computed at load from the light probe. Change the
 * footage and the type re-places itself. Change the beat boundaries and the
 * type re-places itself. There is no coordinate in this file that a person
 * chose by looking at a frame.
 */

import { LightProbe, accentFrom, contrastWith, TYPE_LUMA } from './probe.js';
import { Surface } from './draw.js';

export const DURATION = 5.041667;
export const FRAME_ASPECT = 720 / 1200;

/*
 * Candidate slots, in probe cells, on a 9 x 15 grid.
 *
 * Eight vertical stations by three horizontal ones, overlapping. This is a menu
 * for a solver rather than a layout, and a solver with twenty-four options that
 * half cover each other finds a better answer than one with six that tile
 * cleanly.
 *
 * The blocks are 5 cells wide by 2 tall: 400 x 160 in frame pixels, against
 * beats that render at about 400 x 60. Sizing them was not a free choice.
 *
 *   Too small and the certificate is a lie. The measured rectangle has to
 *   contain every glyph, or the page is guaranteeing contrast for pixels the
 *   type does not sit on.
 *
 *   Too large and, now that the probe reports maxima, every slot is condemned
 *   by whatever bright thing happens to fall in the parts of it nothing covers.
 *   At 5 x 3 the best available slot for the last beat scores 2.5:1 and the
 *   solver has nowhere to go. At 5 x 2 the same beat scores 7.6:1. Nothing
 *   about the film changed; the block stopped claiming territory it was not
 *   using.
 *
 * That is the whole trade, and it is why the beats are two lines. The copy was
 * cut to fit a rectangle that could be honestly certified, rather than the
 * rectangle being grown to fit the copy.
 */
export const SLOTS = [];
for (const [rowName, row] of [
  ['top', 0], ['high', 2], ['upper', 4], ['mid', 6],
  ['lower', 8], ['low', 10], ['foot', 12], ['base', 13],
]) {
  for (const [colName, col] of [['left', 0], ['centre', 2], ['right', 4]]) {
    SLOTS.push({ name: `${rowName}-${colName}`, col, row, w: 5, h: 2 });
  }
}

/*
 * Six beats across 120 frames.
 *
 * The boundaries are not evenly spaced and are not arbitrary. They are cut on
 * the lighting, which is the only thing in this film that changes: the lamp
 * enters, travels left, climbs, blooms against the far wall, falls away, and
 * leaves the floor warm. Proof 04 cut its beats on hard cuts and proof 05
 * discovered its footage had none. This footage has no cuts and no edit at all,
 * so the beats are cut on exposure, which is measured rather than watched.
 */
export const BEATS = [
  { from: 0, to: 19 },
  { from: 20, to: 43 },
  { from: 44, to: 63 },
  { from: 64, to: 83 },
  { from: 84, to: 103 },
  { from: 104, to: 119 },
];

/* Damping. Same constants as proofs 04 and 05; they were arrived at with a
   trackpad and there is no reason to relitigate them here. */
const SMOOTHING = 0.24;
const EPSILON = 0.002;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;

export function mountFlight({ manifest, sequence, root = document }) {
  const section = root.querySelector('[data-flight]');
  const stage = root.querySelector('[data-stage]');
  const canvas = root.querySelector('[data-canvas]');
  const bloom = root.querySelector('[data-bloom]');
  const meter = root.querySelector('[data-meter]');
  const beatEls = [...root.querySelectorAll('[data-beat]')];

  const probe = new LightProbe(manifest);
  const surface = new Surface(canvas, FRAME_ASPECT);

  /*
   * The accent, derived once from the 240 plate samples the extractor took.
   * If the footage were replaced with something with no colour in it at all
   * this returns null, and the page keeps the type colour it already has rather
   * than painting itself with a fallback nobody chose.
   */
  const accent = accentFrom([...manifest.platesTop, ...manifest.platesBottom]);
  if (accent.hex) root.documentElement.style.setProperty('--accent', accent.hex);

  /*
   * Ambient range, normalised against the clip's own extremes rather than
   * against 0 and 1. This film lives between 0.17 and 0.28 mean luminance;
   * mapping that raw onto the page's ambient range would produce an effect
   * with an amplitude of eleven percent of nothing. What the page wants to
   * express is "darkest this film gets" to "brightest this film gets", which
   * is a property of the film and has to be measured from it.
   */
  let lo = 1;
  let hi = 0;
  for (let f = 0; f < probe.count; f++) {
    const e = probe.exposure(f);
    if (e < lo) lo = e;
    if (e > hi) hi = e;
  }
  const normalise = (e) => (hi - lo < 1e-6 ? 0 : clamp01((e - lo) / (hi - lo)));

  /* Solve every beat against the probe. This is the whole idea, and it is
     eleven lines. */
  const placements = BEATS.map((beat, i) => {
    const ranked = probe.solve(SLOTS, beat.from, beat.to);
    const best = ranked[0];
    return {
      ...beat,
      index: i,
      el: beatEls[i] || null,
      ranked,
      slot: best.slot,
      worst: best.worst,
      worstFrame: best.worstFrame,
      ratio: best.ratio,
    };
  });

  /*
   * Position each beat's element over the stage from its solved slot.
   *
   * Percentages, not pixels, so this survives every resize without recomputing
   * anything, and so a slot expressed in cells stays expressed in cells all the
   * way to the DOM. The one-cell inset keeps the text off the measured block's
   * own edge, which means the rendered glyphs are strictly inside the region
   * whose contrast was certified rather than flush against its boundary.
   */
  const place = () => {
    const insetX = 100 / probe.cols / 3;
    for (const p of placements) {
      if (!p.el) continue;
      p.el.style.left = `${(p.slot.col / probe.cols) * 100 + insetX}%`;
      p.el.style.top = `${(p.slot.row / probe.rows) * 100}%`;
      p.el.style.width = `${(p.slot.w / probe.cols) * 100 - insetX * 2}%`;
      p.el.style.height = `${(p.slot.h / probe.rows) * 100}%`;
      p.el.dataset.slot = p.slot.name;
    }
    return contain();
  };

  /*
   * The guarantee, checked rather than asserted.
   *
   * Everything above certifies a RECTANGLE. That certificate only transfers to
   * the type if the type is inside the rectangle, and whether it is depends on
   * the viewport, the reader's font size, the language, and how the line
   * happened to break. None of those are known when the slot is solved.
   *
   * This is not a theoretical gap. The block cannot simply be grown to fit:
   * measured exhaustively over every position on this film, 5x2 is the only
   * geometry that certifies at all. At 5x3 the best available slot for the last
   * beat is 2.5:1 and at 5x4 nothing anywhere clears 0.9:1. There is exactly one
   * pocket of darkness in this footage large enough to stand in, it is 400 x 160
   * frame pixels, and it does not negotiate.
   *
   * So when the type does not fit, the type leaves. All of the beats, not just
   * the one that overflowed, because six beats where five are in the picture and
   * one is under it is worse than six that agree. Below the stage there is
   * nothing but the page's own black and no contrast question to answer.
   *
   * A phone is the ordinary case for this, not an edge case: the block is a
   * fixed fraction of the frame, the frame is half as wide, and type has a
   * minimum readable size that does not scale with it.
   */
  const contain = () => {
    stage.classList.remove('is-spilled');
    const spilled = placements.some((p) => p.el && p.el.scrollHeight > p.el.clientHeight + 1);
    stage.classList.toggle('is-spilled', spilled);
    return spilled;
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = 0;
  let current = 0;
  let dirty = true;
  let activeBeat = -1;
  let lastMeter = '';

  const onScroll = () => {
    const rect = section.getBoundingClientRect();
    const span = section.offsetHeight - window.innerHeight;
    target = span > 0 ? clamp01(-rect.top / span) : 0;
  };

  const syncBeats = (frame) => {
    let next = -1;
    for (const p of placements) if (frame >= p.from && frame <= p.to) next = p.index;
    if (next === activeBeat) return;
    activeBeat = next;
    for (const p of placements) {
      if (p.el) p.el.classList.toggle('is-live', p.index === activeBeat);
    }
  };

  /*
   * The apparatus. Every proof in this set carries one, and here it is the
   * disclosure that makes the page honest: it names the slot the solver chose
   * and the contrast that choice guarantees, live, while you read type sitting
   * in it. A page that places its own type by measurement should be willing to
   * show the measurement.
   */
  const syncMeter = (frame) => {
    if (!meter) return;
    const p = placements[Math.max(activeBeat, 0)];
    const seconds = (frame / (probe.count - 1)) * DURATION;
    const here = probe.peak(frame, p.slot);
    const spilled = stage.classList.contains('is-spilled');
    const text = [
      `frame ${String(frame + 1).padStart(3, '0')} / ${probe.count}`,
      `t ${seconds.toFixed(2)}s`,
      `exposure ${(probe.exposure(frame) * 100).toFixed(1)}`,
      `slot ${spilled ? 'outside' : p.slot.name}`,
      spilled ? 'type does not fit' : `here ${contrastWith(TYPE_LUMA, here).toFixed(1)}:1`,
      spilled ? 'placement withdrawn' : `worst ${p.ratio.toFixed(1)}:1`,
    ].join('\n');
    if (text === lastMeter) return;
    lastMeter = text;
    meter.textContent = text;
  };

  /*
   * The page's own light. Two expressions of one measured number: the section
   * lifts off black, and a soft bloom behind the stage brightens.
   *
   * Both are deliberately small. The film is the light source and the page is a
   * different room that happens to contain it; a page that matched the film's
   * exposure would be a page whose background flashes, which is the fault proof
   * 05 spent a whole mechanism avoiding. This one only breathes.
   */
  const syncAmbient = (frame) => {
    const lit = normalise(probe.exposure(frame));
    section.style.setProperty('--lit', lit.toFixed(3));
    if (bloom) bloom.style.opacity = (0.10 + lit * 0.30).toFixed(3);
  };

  const draw = () => {
    const index = Math.round(current * (sequence.count - 1));
    surface.paint(sequence.get(index));
    syncBeats(index);
    syncAmbient(index);
    syncMeter(index);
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

  /* Re-solving on resize is not needed - the slots are in frame space and the
     film has not changed - but re-checking containment is, because that is the
     one part of the guarantee that depends on how wide the window happens to
     be. */
  const onResize = () => {
    surface.resize();
    contain();
    onScroll();
    dirty = true;
  };

  return {
    probe,
    accent,
    placements,
    sequence,
    redraw: () => { dirty = true; },
    start() {
      this.spilled = place();
      surface.resize();
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
      requestAnimationFrame(tick);
    },
  };
}
