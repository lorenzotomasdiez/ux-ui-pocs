/*
 * drift.js - Scroll mapping for a fixed backdrop, plus velocity tracking.
 *
 * Architecturally this is where proof 03 departs from 01 and 02, not just in
 * surface but in how the page is built.
 *
 * Proofs 01 and 02 pin a canvas inside an oversized spacer and map that
 * spacer's travel to the frame index. Copy is absolutely positioned over the
 * pinned viewport and toggled by scroll range. That works, but it makes the
 * document a container for the animation.
 *
 * Here the canvas is `position: fixed` and the document is ordinary flow. The
 * frame index maps to the whole page's scroll progress, so adding or removing a
 * section reflows the flight automatically instead of needing the spacer and
 * the beat ranges retuned. The animation is a backdrop the document sits on.
 *
 * The trade is control: there is no pacing table here, because there are no
 * beats to hold for. Section heights set the rhythm. That is the honest choice
 * for this architecture, and the reason it is a different proof rather than a
 * reskin.
 */

import { FrameSequence } from './frames.js';
import { WarpRenderer } from './warp.js';

const FALLBACK_MANIFEST = {
  frameCount: 180,
  pattern: 'frames/{tier}/{index}.jpg',
  indexPad: 4,
  indexBase: 1,
};

const POSITION_SMOOTHING = 0.12;
const VELOCITY_SMOOTHING = 0.16;
const VELOCITY_DECAY     = 0.92;  // how fast the distortion relaxes once still
const VELOCITY_GAIN      = 34;    // progress-per-frame -> roughly -1..1
const EPSILON            = 0.0012;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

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

export async function initDrift({ canvas, hud, sections, loader }) {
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

  const renderer = new WarpRenderer(canvas, {
    /* Each tap is three texture fetches. Five taps is fifteen samples per
       fragment, which is fine on a desktop GPU and not on a phone. */
    taps: tier === 'mobile' ? 3 : 5,
    smear: tier === 'mobile' ? 0.06 : 0.085,
    /* Reduced motion keeps the flight but removes every velocity response,
       which is precisely the thing the preference is asking about. */
    wave: reduceMotion ? 0 : 0.020,
    split: reduceMotion ? 0 : 0.008,
    lens: reduceMotion ? 0 : 1,
  });

  const counter = hud.querySelector('[data-frame-counter]');
  const meter = hud.querySelector('[data-drift-meter]');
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
  let target = 0;
  let current = 0;
  let velocity = 0;
  let phase = 0;
  let shownFrame = -1;
  let dirty = true;

  const measure = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (renderer.resize(rect.width, rect.height, dpr)) dirty = true;
  };

  /* Whole-document progress, not a spacer's. This is the architectural change. */
  const readScroll = () => {
    const doc = document.documentElement;
    const travel = doc.scrollHeight - window.innerHeight;
    target = travel <= 0 ? 0 : clamp(window.scrollY / travel, 0, 1);
    dirty = true;
  };

  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => entries.forEach((e) => e.target.classList.toggle('is-visible', e.isIntersecting)),
        { rootMargin: '-12% 0px -12% 0px' },
      )
    : null;
  if (io) sections.forEach((s) => io.observe(s));
  else sections.forEach((s) => s.classList.add('is-visible'));

  const lastFrame = sequence.count - 1;

  const tick = () => {
    const previous = current;
    const settling = Math.abs(target - current) > EPSILON;

    if (dirty || settling || Math.abs(velocity) > 0.001) {
      /* Reduced motion snaps rather than eases. Proofs 01 and 02 do the same;
         easing the position is itself motion, and leaving it in here would mean
         the preference only removed the distortion and not the drift. */
      if (reduceMotion) current = target;
      else {
        current += (target - current) * POSITION_SMOOTHING;
        if (!settling) current = target;
      }

      /* Velocity is derived from the smoothed position, not from raw scroll
         events. Raw deltas are spiky and arrive at the input device's rate;
         this is per-rendered-frame and already eased, so the distortion tracks
         what is actually on screen. */
      if (reduceMotion) {
        velocity = 0;
      } else {
        const instant = (current - previous) * VELOCITY_GAIN;
        velocity += (instant - velocity) * VELOCITY_SMOOTHING;
        velocity *= VELOCITY_DECAY;
        velocity = clamp(velocity, -1, 1);
        if (Math.abs(velocity) < 0.0008) velocity = 0;
      }

      /* The wave phase advances with distance travelled rather than with a
         clock, so a stationary page is perfectly still. Using a clock here
         would leave it shimmering forever. */
      phase += Math.abs(current - previous) * 60;

      const index = Math.round(current * lastFrame);
      if (index !== shownFrame) {
        const bitmap = sequence.get(index);
        if (bitmap) {
          renderer.setSource(bitmap);
          shownFrame = index;
        }
      }

      renderer.setMotion(velocity, phase);
      renderer.render(dpr);

      counter.textContent = `${String(shownFrame + 1).padStart(3, '0')} / ${sequence.count}`;
      const mag = Math.min(1, Math.abs(velocity));
      meter.style.transform = `scaleX(${mag.toFixed(3)})`;
      meter.dataset.dir = velocity > 0.01 ? 'down' : velocity < -0.01 ? 'up' : 'idle';

      dirty = false;
    }
    requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', readScroll, { passive: true });
  window.addEventListener('resize', () => { measure(); readScroll(); });

  if (!reduceMotion) {
    window.addEventListener('pointermove', (e) => {
      renderer.setMouse(e.clientX, e.clientY, dpr);
      dirty = true;
    }, { passive: true });
  }

  measure();
  readScroll();
  current = target;
  requestAnimationFrame(tick);

  sequence.done.then(() => { shownFrame = -1; dirty = true; });

  return { sequence, renderer, tier };
}
