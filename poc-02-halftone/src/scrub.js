/*
 * scrub.js - Scroll-to-frame mapping and render loop.
 *
 * Deliberately near-identical to POC 1's. The point of this POC is that the
 * scroll engine is agnostic to the surface treatment: swapping a Bayer dither
 * for four rotated CMYK screens changes one import and a handful of constants,
 * and nothing else.
 *
 * The differences from POC 1, and why:
 *   - imports HalftoneRenderer instead of DitherRenderer
 *   - a slightly slower settle, because halftone dots read as heavier than
 *     dither cells and a fast settle makes them look like they are vibrating
 *   - a coarser screen ruling on mobile, since dot pitch has to grow with
 *     pixel density to stay visible
 */

import { FrameSequence } from './frames.js';
import { HalftoneRenderer } from './halftone.js';

const FALLBACK_MANIFEST = {
  frameCount: 180,
  pattern: 'frames/{tier}/{index}.jpg',
  indexPad: 4,
  indexBase: 1,
};

/* Anchors mapping scroll progress to footage progress, smoothstepped between.
   Where the columns advance at different rates the flight slows or accelerates.
   The holds are positioned under each spread of copy. */
const PACING = [
  { scroll: 0.00, frame: 0.00 },
  { scroll: 0.14, frame: 0.13 },
  { scroll: 0.28, frame: 0.19 }, // hold - first spread
  { scroll: 0.44, frame: 0.46 },
  { scroll: 0.58, frame: 0.53 }, // hold - second spread
  { scroll: 0.74, frame: 0.82 },
  { scroll: 0.88, frame: 0.89 }, // hold - third spread
  { scroll: 1.00, frame: 1.00 },
];

const SMOOTHING = 0.11;
const EPSILON   = 0.0015;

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

  const renderer = new HalftoneRenderer(canvas, {
    /* Dot pitch is in CSS pixels and scaled by DPR at draw time, so a phone
       gets physically comparable dots rather than four times as many. */
    cell: tier === 'mobile' ? 4.2 : 5.2,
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
  let target = 0;
  let current = 0;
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

  sequence.done.then(() => { shownFrame = -1; dirty = true; });

  return { sequence, renderer, tier };
}
