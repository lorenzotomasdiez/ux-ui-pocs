/*
 * flight.js - The scrubber, for footage that was already finished.
 *
 * The four architectures before this one:
 *
 *   01, 02   the page IS the flight
 *   03       the flight is the page's BACKDROP
 *   04       the flight is one SECTION of an otherwise normal page
 *   05       the flight is a SHARED RESOURCE the whole document draws from
 *
 * That last one is the structural idea here. The sequence is loaded once and
 * then used in three different ways: as the scrubber below, as seven stills in
 * the segment map, and as the registered still at the end. Nothing else in the
 * set treats the frames as an asset the document can reach for; in 01 to 04 they
 * belong to the flight and the flight alone.
 *
 * The other departure is where the copy goes, and it is the one that changes the
 * most. Proofs 01 to 04 all composite the page's type ONTO the image, and each
 * of them needed a device to survive doing that: a shadow pool, a paper panel,
 * a frosted plate, a dimmed surround. This page composites nothing.
 *
 * It cannot. The source is a finished advertisement. It has its own headline in
 * its own typeface in four of its seven segments, its own logo, its own closing
 * line and its own call to action. There is no free real estate. Putting a
 * second voice on top of a frame that is already speaking does not produce
 * layered meaning, it produces two people talking at once.
 *
 * So the frame is drawn CONTAIN, which leaves a margin, and the study lives in
 * the margin and never crosses into the picture. That constraint turns out to
 * be a gift: it is the only proof in the set with no legibility device at all,
 * because it is the only one with no overlap to make legible.
 *
 * And the margin follows a rule taken from the footage rather than imposed on
 * it: THE STUDY SPEAKS WHERE THE AD DOES NOT. The bumper, the joins between
 * segments, and the one long stretch where the product is on screen with
 * nothing written over it. Everywhere else the margin shows the apparatus -
 * timecode, frame number, what we are looking at - and shuts up.
 *
 * That is the exact inverse of proof 04, where the copy is on screen at all
 * times except during a cut.
 */

import { FrameSequence } from './frames.js';
import { PlateRenderer } from './plate.js';

const FALLBACK_MANIFEST = {
  frameCount: 220,
  pattern: 'frames/{tier}/{index}.webp',
  indexPad: 4,
  indexBase: 1,
};

export const DURATION = 45.716;

/*
 * The ad, as measured. Boundaries come from ffmpeg scene detection at a
 * threshold of 0.03, expressed as normalised progress.
 *
 * Proof 04's clip had three hard cuts and nothing else. This one has none: at
 * threshold 0.10 the detector reports zero events across all 45 seconds, which
 * is not a bug, it is what a professionally cut commercial looks like. Every
 * boundary below is a dissolve or a push, several frames long.
 *
 * That difference is worth stating because proof 04's whole beat system was
 * built on cuts being instantaneous, so a beat could be timed to end exactly
 * where one landed. Here the boundaries have width, and a note that ends on the
 * nose of one lands in the middle of a dissolve instead of at a chapter break.
 * Hence the ranges in the markup, which are deliberately inset from these.
 *
 * `speaks` records whether the ad carries its own copy through the segment, and
 * `line` is that copy verbatim. Together they are what the margin reads.
 *
 * While the ad is speaking the margin quotes it rather than competing with it.
 * That is the whole compositional trick of this proof stated in one sentence:
 * a study of something does not get to shout over it, but it does get to put
 * the words in quotation marks and set them small.
 *
 * `still` is a chosen frame, not a computed one. The midpoint of a segment is
 * the obvious pick and it is wrong at both ends of this film: the mark has
 * already faded by the middle of its own segment and the cursor has left the
 * button by the middle of the last. Which frame represents a passage is an
 * editorial judgement and it belongs in the table rather than in an average.
 */
export const SEGMENTS = [
  { from: 0.000, to: 0.071, label: 'The mark',            speaks: false, still: 0.010, line: '' },
  { from: 0.071, to: 0.234, label: 'The promise',         speaks: true,  still: 0.160, line: 'One workspace. Zero busywork.' },
  { from: 0.234, to: 0.436, label: 'The workspace',       speaks: true,  still: 0.300, line: 'Capture docs, tasks, and answers in one place.' },
  { from: 0.436, to: 0.597, label: 'The turn to AI',      speaks: true,  still: 0.520, line: 'Ask AI to summarize the work instantly.' },
  { from: 0.597, to: 0.780, label: 'The product, alone',  speaks: false, still: 0.700, line: '' },
  { from: 0.780, to: 0.871, label: 'The line',            speaks: true,  still: 0.820, line: 'Your AI everything app.' },
  { from: 0.871, to: 1.000, label: 'The button',          speaks: true,  still: 0.920, line: 'Get Notion free' },
];

const DEFAULT_PLATE = '#f6f6f4';

/*
 * THE PAGE'S BACKGROUND IS READ OUT OF THE FILM, FRAME BY FRAME.
 *
 * This started as a hand-authored colour ramp: hold off-white, go to ink around
 * 0.78 where the film drops to near-black for its closing line, come back for
 * the button. It worked, and it was wrong twice over.
 *
 * Wrong first because the film's background is not one colour. It sits on
 * #f6f6f4 for six of its seven segments and on pure #ffffff for the illustrated
 * one, which no amount of staring at a mid-shot would have revealed. It came out
 * of measuring the frames.
 *
 * Wrong second because a hand-authored ramp is a transcription of the footage,
 * kept in a second place, guaranteed to drift the moment anyone re-cuts the
 * clip. So the extractor now samples every frame's own background and writes the
 * list into the manifest, and the page paints itself that colour. The dark
 * passage is not a declared event any more. It is just what the film happens to
 * be doing at frame 174, and the page is doing it too.
 *
 * The consequence is the whole visual thesis of this study: there is no boundary
 * anywhere between the artwork and the document carrying it. No letterbox, no
 * card, no border, no drop shadow, no video-shaped rectangle. The picture simply
 * occupies part of a page that is the same colour it is.
 *
 * Two details make it hold up.
 *
 * The ground is SMOOTHED and the frame's plate is not, because the film cuts to
 * white in a single frame and a whole document flicking white in one frame is a
 * fault, not an effect. The page arrives about a fifth of a second late, which
 * reads as a room responding to a screen.
 *
 * That lag would open a visible seam at every transition - a rectangle of the
 * frame's new colour sitting on the page's old one - so the shader closes it.
 * Pixels near the frame's own plate are pulled onto the page's current ground.
 * The substitution is doing nothing at all in the steady state and everything
 * during the half second either side of a change, which is the only reason the
 * smoothing is affordable.
 */
const GROUND_SMOOTH = 0.11;

const SMOOTHING = 0.26;
const EPSILON   = 0.0015;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function hexToRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (c) =>
  '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

export function segmentAt(progress) {
  for (let i = SEGMENTS.length - 1; i >= 0; i--) {
    if (progress >= SEGMENTS[i].from) return { index: i, ...SEGMENTS[i] };
  }
  return { index: 0, ...SEGMENTS[0] };
}

export function timecode(progress) {
  const s = clamp(progress, 0, 1) * DURATION;
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${String(m).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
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

export async function initFlight({ stage, canvas, notes, apparatus }) {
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

  const list = (v) => (Array.isArray(v) && v.length ? v : [DEFAULT_PLATE]);
  const platesTop = list(manifest.platesTop);
  const platesBottom = list(manifest.platesBottom);
  const pick = (arr, i) => arr[clamp(Math.round(i), 0, arr.length - 1)] || DEFAULT_PLATE;
  const plateAt = (i) => [pick(platesTop, i), pick(platesBottom, i)];

  const renderer = new PlateRenderer(canvas, {
    plate: platesTop[0],
    ground: platesTop[0],
  });

  /* Ranges live in the markup next to the prose they gate, so an editorial
     decision about where a note belongs is made where the note is written. */
  const noteRanges = notes.map((el) => ({
    el,
    from: parseFloat(el.dataset.from),
    to: parseFloat(el.dataset.to),
  }));

  let current = 0;
  let target = 0;
  let dirty = true;
  const ground = [hexToRgb(platesTop[0]), hexToRgb(platesBottom[0])];
  let groundKey = '';
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const readScroll = () => {
    const rect = stage.getBoundingClientRect();
    const travel = stage.offsetHeight - window.innerHeight;
    target = travel <= 0 ? 0 : clamp(-rect.top / travel, 0, 1);
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (renderer.resize(rect.width, rect.height, dpr)) dirty = true;
  };

  /* Proper WCAG relative luminance, sRGB linearised. The cheap weighted average
     of the gamma-encoded channels is close enough for most purposes and not for
     this one, because the decision it feeds is a contrast decision. */
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luma = (c) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);

  /*
   * Where light type and dark type are equally legible on the ground, solved
   * rather than guessed.
   *
   * The two type colours are the film's own: #f6f6f4 at L = 0.940 and #202020
   * at L = 0.0144. Contrast against a ground of luminance x is (0.99)/(x+0.05)
   * for the light one and (x+0.05)/(0.0644) for the dark one. Setting them equal
   * gives (x+0.05)^2 = 0.0638, so x = 0.2026, and the worst case anywhere on the
   * page is the 4.4:1 at that exact crossing.
   *
   * A guessed midpoint puts the flip in the wrong place by enough to matter: at
   * 0.45 the ground around #6e6f70 would take dark type at 3.2:1 when light type
   * was available at 4.8:1.
   */
  const FLIP = 0.2026;

  const contrast = (a, b) => {
    const la = luma(a);
    const lb = luma(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  /*
   * The accent is DROPPED rather than shown illegibly.
   *
   * Two states are enough for the type colour, because one of black or white
   * always clears 4.4:1 on any ground. They are not enough for a hue. Halfway
   * through the dissolve into the film's dark passage the ground sits around
   * #6e6f70, and neither the deepened accent nor the film's own vermilion clears
   * 3:1 there, let alone 4.5.
   *
   * There is no third orange that fixes it. So when the ground cannot carry the
   * accent, the accent becomes the type colour and the running label simply
   * loses its colour for the half second the dissolve lasts. Losing a hue is not
   * a defect; showing an unreadable one is.
   */
  /* Keyed by the GROUND they sit on, not by their own lightness. */
  const TYPE   = { onDark: [0xf6, 0xf6, 0xf4], onLight: [0x20, 0x20, 0x20] };
  const ACCENT = { onDark: [0xff, 0x54, 0x25], onLight: [0xcc, 0x32, 0x08] };

  /* Steps both ends of the ground one frame toward the current frame's own
     background. Returns true while either is still moving, so the loop knows to
     keep drawing after the scroll itself has settled. */
  const stepGround = (index) => {
    const want = plateAt(index).map(hexToRgb);
    let moving = false;
    for (let e = 0; e < 2; e++) {
      for (let c = 0; c < 3; c++) {
        const d = want[e][c] - ground[e][c];
        if (Math.abs(d) > 0.4) { ground[e][c] += d * GROUND_SMOOTH; moving = true; }
        else ground[e][c] = want[e][c];
      }
    }
    const top = toHex(ground[0]);
    const bottom = toHex(ground[1]);
    const key = top + bottom;
    if (key !== groundKey) {
      groundKey = key;
      renderer.setGround(top, bottom);
      /* Three custom properties, read by everything in the section. The document
         and the canvas cannot disagree because there is only one set of values.
         `--ground` is the flat mean, for the surfaces that cannot carry a ramp. */
      const mean = ground[0].map((v, i) => (v + ground[1][i]) / 2);
      stage.style.setProperty('--ground', toHex(mean));
      /* Relative luminance of the ground decides the type colour on top of it.
         Computed rather than switched at a declared progress, so the flip lands
         where the contrast actually crosses over and keeps working if the film
         is replaced with a different one.

         The mean and not either end, because the document's share of the ground
         is the flat mean; the two-stop ramp lives inside the canvas, where there
         is no type. See the note in site.css. */
      const on = luma(mean) < FLIP ? 'onDark' : 'onLight';
      stage.classList.toggle('is-dark', on === 'onDark');
      const accent = contrast(ACCENT[on], mean) >= 4.5 ? ACCENT[on] : TYPE[on];
      stage.style.setProperty('--accent', toHex(accent));
    }
    return moving;
  };

  let hasNote = false;

  const syncNotes = (progress) => {
    hasNote = false;
    for (const n of noteRanges) {
      const on = progress >= n.from && progress <= n.to;
      if (on) hasNote = true;
      n.el.classList.toggle('is-live', on);
    }
  };

  let lastLabel = '';

  const syncApparatus = (progress) => {
    if (!apparatus) return;
    const seg = segmentAt(progress);
    const frame = Math.round(progress * (sequence.count - 1)) + 1;
    apparatus.time.textContent = timecode(progress);
    apparatus.frame.textContent = `${String(frame).padStart(3, '0')} / ${sequence.count}`;
    if (seg.label !== lastLabel) {
      lastLabel = seg.label;
      apparatus.label.textContent = seg.label;
      apparatus.quote.textContent = seg.line;
    }
    /* The quote yields to a study note whenever one is live. They are ranged
       not to collide, but the guard is mechanical rather than trusted to the
       numbers staying correct through a future edit. */
    apparatus.root.classList.toggle('has-quote', seg.speaks && !hasNote);
  };

  const draw = () => {
    /* Scroll position is frame position. Proof 04 shipped a pacing table with
       holds in it and measured 83% of its flight frozen; the correction stands
       and is inherited here without re-litigating it. */
    const index = current * (sequence.count - 1);
    const bitmap = sequence.get(index);
    if (bitmap) renderer.setSource(bitmap);
    /* The frame's own background, not the page's. These are the same number in
       the steady state and different for about a fifth of a second either side
       of a change, which is exactly the interval the substitution exists for. */
    renderer.setPlate(...plateAt(index));
    renderer.render();
    syncNotes(current);
    syncApparatus(current);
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
    /* Always stepped, never gated on `dirty`: the ground is still catching up
       for a moment after the scroll itself has settled. */
    if (stepGround(current * (sequence.count - 1))) dirty = true;
    if (dirty) { draw(); dirty = false; }
    requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', () => { readScroll(); dirty = true; }, { passive: true });
  window.addEventListener('resize', () => { resize(); readScroll(); dirty = true; }, { passive: true });

  resize();
  readScroll();
  current = target;

  return {
    sequence,
    tier,
    renderer,
    start() { requestAnimationFrame(tick); },
  };
}
