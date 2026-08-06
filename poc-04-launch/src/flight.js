/*
 * flight.js - Scroll mapping for a flight that is a SECTION, not a page.
 *
 * The third architecture in this repo, and the first one chosen for a reason
 * that is not aesthetic.
 *
 *   Proof 01, 02   the page IS the flight; a pinned canvas in a tall spacer
 *   Proof 03       the flight is the page's BACKDROP; fixed, whole-document
 *   Proof 04       the flight is one MODULE inside an otherwise normal page
 *
 * A launch page has work to do that a scrubbed sequence is bad at: pricing,
 * objections, a form. Those want ordinary flow, ordinary anchors and ordinary
 * copy-paste. So the flight gets one scroll-locked section to make its argument
 * in, and the rest of the page is a conventional document underneath it.
 *
 * That is also the honest version of the technique. Real product pages do not
 * scrub for their entire height; the effect is a chapter, not a format.
 *
 * The other departure is the pacing table. In proofs 01 and 02 the holds sit
 * where the footage is prettiest. Here they sit where a claim has to be read,
 * and the beats own the timing: PACING is derived from BEATS rather than tuned
 * beside it, so moving a claim moves the hold with it and the two cannot drift
 * apart.
 */

import { FrameSequence } from './frames.js';
import { FocusRenderer } from './focus.js';

const FALLBACK_MANIFEST = {
  frameCount: 180,
  pattern: 'frames/{tier}/{index}.jpg',
  indexPad: 4,
  indexBase: 1,
};

/*
 * The argument, in order. `enter`/`exit` are positions along the section's
 * scroll travel; `frame` is where the footage should be while the beat is read.
 *
 * Because `frame` is declared per beat, the footage holds still for the whole
 * time a beat is on screen and only travels in the gaps between them. That is
 * the opposite of proofs 01 and 02, where the copy was fitted around a flight
 * that had already been timed.
 */
/*
 * Scroll maps to frame LINEARLY, and the beats are derived from the footage
 * rather than the other way round. Both of those are corrections.
 *
 * The first version did what proofs 01 and 02 do: it held the image still while
 * each beat was on screen, on the theory that a hold is where a claim gets
 * read. Measured, that theory produced a page where 83% of the flight's scroll
 * rendered a frozen image, only 39 of the 180 frames were reachable at all, and
 * the remaining 141 went past inside four slivers 5% of the scroll wide.
 *
 * Read back, that is exactly what it felt like: stuck, then a lurch, stuck,
 * then a lurch.
 *
 * The deeper mistake was conceptual. Holding the image still holds the
 * TRANSFORMATION still, and the transformation is the entire content of this
 * clip. Freezing on the finished ice cream throws away the statue becoming it.
 * A hold is right when the image is decoration, which is what proofs 01 and 02
 * are. Here it is evidence, and evidence should keep playing.
 *
 * So the pacing table is gone. Scroll position is frame position, the image
 * never stops, and every one of the 180 frames gets its own slice of scroll.
 *
 * What survives is the alignment, and it is now derived instead of tuned: the
 * clip's three hard cuts are declared as data, each beat covers exactly one
 * segment between them, and GAP keeps the copy off screen while a cut happens.
 * A cut therefore always lands between two beats, which reads as a chapter
 * break rather than as a glitch.
 */

/* Measured off the source clip with ffmpeg scene detection, as frame progress. */
const CUTS = [0.242, 0.496, 0.766];

/* Half-width of the copy-free zone around each cut. */
const GAP = 0.030;

/* Focus point per segment. The push-in is continuous and global, see frameAt. */
const FOCUS = [
  [0.50, 0.44],  // A, subject swap, centred
  [0.42, 0.40],  // B, the face, copy sits right
  [0.66, 0.50],  // C, the angle grid, copy sits left
  [0.40, 0.44],  // D, the close-up, copy sits right
];

const ZOOM_START = 1.0;
const ZOOM_END   = 1.13;

/*
 * A larger number here than it looks: it converges in about a dozen frames
 * rather than thirty, so a fast flick tracks the scroll instead of trailing it
 * by half a second. The old value was inherited from proof 01, where the pacing
 * table was doing the smoothing and this only had to take the edge off.
 */
const SMOOTHING = 0.26;
const EPSILON   = 0.0015;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp  = (a, b, t) => a + (b - a) * t;

/*
 * Segment bounds, then each beat inset from its segment by GAP.
 *
 * The inset applies at CUTS only. The first beat still enters immediately and
 * the last still runs to the end, because there is no cut at either end of the
 * clip and a gap there would just be a stretch of treated image with nothing to
 * read against it.
 */
function buildBeats(cuts, focus) {
  const bounds = [0, ...cuts, 1];
  return focus.map((f, i) => ({
    enter: i === 0 ? 0 : bounds[i] + GAP,
    exit: i === focus.length - 1 ? 1 : bounds[i + 1] - GAP,
    focus: f,
  }));
}

const BEATS = buildBeats(CUTS, FOCUS);

/*
 * Framing is continuous for the same reason the frame index is: a push-in that
 * parks for a fifth of the scroll is another way of telling someone the page
 * has stopped responding to them.
 */
function frameAt(progress) {
  const zoom = lerp(ZOOM_START, ZOOM_END, progress);

  /* Focus eases between the segment centres it belongs to, so it is moving
     even mid-segment, and it arrives on the new segment at the cut. */
  const bounds = [0, ...CUTS, 1];
  let i = 0;
  while (i < CUTS.length && progress > bounds[i + 1]) i++;
  const span = bounds[i + 1] - bounds[i];
  const t = span <= 0 ? 0 : (progress - bounds[i]) / span;
  const next = FOCUS[Math.min(i + 1, FOCUS.length - 1)];
  const from = FOCUS[i];
  /* Sit on the segment's own focus for its first two thirds, then lead into the
     next one so the cut does not also jump the composition. */
  const blend = clamp((t - 0.66) / 0.34, 0, 1);

  return {
    zoom,
    focus: [lerp(from[0], next[0], blend), lerp(from[1], next[1], blend)],
  };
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

export async function initFlight({ stage, canvas, beats, status }) {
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

  const renderer = new FocusRenderer(canvas, {
    /* A phone shows the frame smaller, so the surround treatment has to be
       lighter or the focus region eats the whole shot. */
    focusOuter: tier === 'mobile' ? 0.78 : 0.62,
    dim: tier === 'mobile' ? 0.54 : 0.62,
  });

  let current = 0;
  let target = 0;
  let dirty = true;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const readScroll = () => {
    const rect = stage.getBoundingClientRect();
    const travel = stage.offsetHeight - window.innerHeight;
    target = travel <= 0 ? 0 : clamp(-rect.top / travel, 0, 1);
  };

  const syncBeats = (progress) => {
    for (let i = 0; i < beats.length; i++) {
      const b = BEATS[i];
      const on = b && progress >= b.enter && progress <= b.exit;
      beats[i].classList.toggle('is-live', on);
    }
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (renderer.resize(rect.width, rect.height, dpr)) dirty = true;
  };

  const draw = () => {
    /* Scroll progress IS frame progress. No pacing function; see the note above. */
    const p = current;
    const bitmap = sequence.get(p * (sequence.count - 1));
    if (bitmap) renderer.setSource(bitmap);
    const { zoom, focus } = frameAt(current);
    renderer.setFraming(zoom, focus[0], focus[1]);
    renderer.render();
    if (status) {
      status.textContent = `${String(Math.round(p * (sequence.count - 1)) + 1).padStart(3, '0')} / ${sequence.count}`;
    }
  };

  const tick = () => {
    if (reduceMotion) {
      current = target;
    } else if (Math.abs(target - current) > EPSILON) {
      current += (target - current) * SMOOTHING;
      dirty = true;
    } else if (current !== target) {
      current = target;
      dirty = true;
    }
    if (dirty) {
      draw();
      syncBeats(current);
      dirty = false;
    }
    requestAnimationFrame(tick);
  };

  const onScroll = () => { readScroll(); dirty = true; };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { resize(); readScroll(); dirty = true; }, { passive: true });

  resize();
  readScroll();
  current = target;

  return {
    sequence,
    tier,
    start() {
      requestAnimationFrame(tick);
    },
  };
}
