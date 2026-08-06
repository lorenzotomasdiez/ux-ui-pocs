/*
 * scrub.js - Maps scroll position to frames and drives the render loop.
 *
 * The whole illusion is three lines of arithmetic:
 *
 *   progress = (scrollY - stageTop) / (stageHeight - viewportHeight)
 *   frame    = pacing(progress) * (frameCount - 1)
 *   render(frames[round(frame)])
 *
 * Everything else in this file exists to make those three lines feel expensive:
 * a pacing table that decouples scroll distance from footage time, inertial
 * smoothing so the flight settles instead of snapping, and a device tier so a
 * phone never downloads the desktop sequence.
 */

import { FrameSequence } from './frames.js';
import { DitherRenderer } from './dither.js';

const FALLBACK_MANIFEST = {
  frameCount: 180,
  pattern: 'frames/{tier}/{index}.jpg',
  indexPad: 4,
  indexBase: 1,
};

/*
 * Pacing table. Anchors map scroll progress to footage progress; between them
 * the curve is smoothstepped. Where the two columns advance at different rates
 * the footage appears to slow down or accelerate, which is how a beat of copy
 * gets room to be read without the flight stalling outright.
 */
const PACING = [
  { scroll: 0.00, frame: 0.00 },
  { scroll: 0.16, frame: 0.15 },
  { scroll: 0.30, frame: 0.21 }, // hold - first beat
  { scroll: 0.48, frame: 0.50 },
  { scroll: 0.60, frame: 0.56 }, // hold - second beat
  { scroll: 0.78, frame: 0.85 },
  { scroll: 0.90, frame: 0.91 }, // hold - third beat
  { scroll: 1.00, frame: 1.00 },
];

const SMOOTHING = 0.14;   // per-frame lerp toward the scroll target
const EPSILON   = 0.0015; // below this the flight is considered settled

const smoothstep = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function pace(progress) {
  const p = clamp01(progress);
  for (let i = 1; i < PACING.length; i++) {
    const a = PACING[i - 1];
    const b = PACING[i];
    if (p <= b.scroll) {
      const span = b.scroll - a.scroll;
      const t = span === 0 ? 0 : (p - a.scroll) / span;
      return a.frame + (b.frame - a.frame) * smoothstep(t);
    }
  }
  return 1;
}

function pickTier() {
  const conn = navigator.connection || {};
  if (conn.saveData) return 'mobile';
  if (/2g|slow-2g/.test(conn.effectiveType || '')) return 'mobile';
  const short = Math.min(window.innerWidth, window.innerHeight);
  if (short <= 540 || window.matchMedia('(pointer: coarse)').matches) return 'mobile';
  return 'desktop';
}

async function loadManifest() {
  try {
    const res = await fetch('frames/manifest.json');
    if (!res.ok) throw new Error(String(res.status));
    return { ...FALLBACK_MANIFEST, ...(await res.json()) };
  } catch {
    /* file:// or a missing manifest - the defaults match what the pipeline emits. */
    return FALLBACK_MANIFEST;
  }
}

export async function initFlight({ stage, canvas, hud, beats, loader }) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const manifest = await loadManifest();
  const tier = pickTier();

  const sequence = new FrameSequence({
    count: manifest.frameCount,
    pattern: manifest.pattern,
    tier,
    indexPad: manifest.indexPad,
    indexBase: manifest.indexBase,
  });

  const renderer = new DitherRenderer(canvas, {
    cell: tier === 'mobile' ? 2.0 : 2.4,
    lens: reduceMotion ? 0 : 1,
  });

  const counter = hud.querySelector('[data-frame-counter]');
  const rail = hud.querySelector('[data-rail-fill]');
  const bar = loader.querySelector('[data-loader-bar]');
  const pct = loader.querySelector('[data-loader-pct]');
  const meta = loader.querySelector('[data-loader-meta]');
  meta.textContent = `${manifest.frameCount} frames / ${tier}`;

  await sequence.load({
    readyAt: reduceMotion ? 1 : 30,
    onProgress: (done, total) => {
      const ratio = done / total;
      bar.style.transform = `scaleX(${ratio})`;
      pct.textContent = String(Math.round(ratio * 100)).padStart(3, '0');
    },
  });

  loader.classList.add('is-done');
  document.documentElement.classList.add('is-ready');

  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let viewportH = window.innerHeight;
  let target = 0;      // scroll-derived footage progress
  let current = 0;     // smoothed footage progress
  let shownFrame = -1;
  let dirty = true;

  const measure = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportH = window.innerHeight;
    const rect = canvas.getBoundingClientRect();
    if (renderer.resize(rect.width, rect.height, dpr)) dirty = true;
  };

  const readScroll = () => {
    const rect = stage.getBoundingClientRect();
    const scrolled = -rect.top;
    const travel = stage.offsetHeight - viewportH;
    target = pace(travel <= 0 ? 0 : scrolled / travel);
    dirty = true;
  };

  const applyBeats = (progress) => {
    for (const beat of beats) {
      const from = parseFloat(beat.dataset.from);
      const to = parseFloat(beat.dataset.to);
      beat.classList.toggle('is-active', progress >= from && progress <= to);
    }
  };

  const lastFrame = sequence.count - 1;

  const tick = () => {
    if (dirty || Math.abs(target - current) > EPSILON) {
      current = reduceMotion ? target : current + (target - current) * SMOOTHING;
      if (Math.abs(target - current) <= EPSILON) current = target;

      const index = Math.round(current * lastFrame);
      if (index !== shownFrame) {
        const bitmap = sequence.get(index);
        if (bitmap) {
          renderer.setSource(bitmap);
          shownFrame = index;
        }
      }
      renderer.render(dpr);

      counter.textContent = `${String(shownFrame + 1).padStart(3, '0')} / ${sequence.count}`;
      rail.style.transform = `scaleY(${current})`;
      applyBeats(current);
      dirty = false;
    }
    requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', readScroll, { passive: true });
  window.addEventListener('resize', () => { measure(); readScroll(); });

  if (!reduceMotion) {
    stage.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      renderer.setMouse(e.clientX - rect.left, e.clientY - rect.top, dpr);
      dirty = true;
    }, { passive: true });
    stage.addEventListener('pointerleave', () => {
      renderer.clearMouse();
      dirty = true;
    });
  }

  measure();
  readScroll();
  current = target;
  requestAnimationFrame(tick);

  /* Late-arriving frames should replace whatever neighbour is standing in. */
  sequence.done.then(() => { shownFrame = -1; dirty = true; });

  return { sequence, renderer, tier };
}
