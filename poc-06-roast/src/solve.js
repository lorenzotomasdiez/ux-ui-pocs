/*
 * solve.js - The mechanism, shown rather than claimed.
 *
 * The flight above this section places type by measurement and then asks to be
 * believed. This section hands over the instrument: pick any frame, and it
 * scores all fifteen candidate slots against that frame and draws the best and
 * the worst on top of it with their contrast ratios.
 *
 * It exists because the argument is not "the type is readable". Anyone can see
 * that. The argument is that the readable placement is NOT STABLE - that a slot
 * which measures 6.5:1 at the start of this five-second clip measures 1.4:1 by
 * the end of it, and that no amount of looking at a key frame reveals that. A
 * claim about frames you cannot see is worth nothing unless you can see them.
 *
 * It reuses the decoded bitmaps the flight already loaded, which is proof 05's
 * finding carried forward: a frame sequence is a document asset, not a
 * scrubber's private buffer. This whole section costs one drawImage per input
 * event and not one byte of network.
 */

import { Surface } from './draw.js';
import { contrastWith, TYPE_LUMA } from './probe.js';
import { FRAME_ASPECT, SLOTS } from './flight.js';

/* WCAG AA for normal-size text. The beats render large enough to qualify for
   the 3:1 large-text threshold at most viewports and not at all of them, so the
   stricter number is the one used, here and in the solver. */
const FLOOR = 4.5;

export function mountSolve({ probe, sequence, root = document }) {
  const canvas = root.querySelector('[data-solve-canvas]');
  const overlay = root.querySelector('[data-solve-overlay]');
  const slider = root.querySelector('[data-solve-slider]');
  const readout = root.querySelector('[data-solve-readout]');
  if (!canvas || !slider) return null;

  const surface = new Surface(canvas, FRAME_ASPECT);
  slider.max = String(probe.count - 1);

  /* Two marks, reused rather than rebuilt, so scrubbing does not churn the DOM
     sixty times a second. */
  const mark = (kind) => {
    const el = document.createElement('div');
    el.className = `mark mark--${kind}`;
    el.innerHTML = '<span class="mark__tag"></span>';
    overlay.appendChild(el);
    return el;
  };
  const bestMark = mark('best');
  const worstMark = mark('worst');

  const put = (el, slot, label, ok) => {
    el.style.left = `${(slot.col / probe.cols) * 100}%`;
    el.style.top = `${(slot.row / probe.rows) * 100}%`;
    el.style.width = `${(slot.w / probe.cols) * 100}%`;
    el.style.height = `${(slot.h / probe.rows) * 100}%`;
    el.dataset.ok = ok ? 'yes' : 'no';
    el.querySelector('.mark__tag').textContent = label;
  };

  const render = () => {
    const frame = Number(slider.value);
    surface.resize();
    surface.paint(sequence.get(frame));

    /* Scored on this frame alone, unlike the flight, which scores over a whole
       beat. Here the reader is choosing the frame, so the frame is the range. */
    const ranked = SLOTS.map((slot) => {
      const max = probe.peak(frame, slot);
      return { slot, max, ratio: contrastWith(TYPE_LUMA, max) };
    }).sort((a, b) => a.max - b.max);

    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    put(bestMark, best.slot, `${best.slot.name} · ${best.ratio.toFixed(1)}:1`, best.ratio >= FLOOR);
    put(worstMark, worst.slot, `${worst.slot.name} · ${worst.ratio.toFixed(1)}:1`, worst.ratio >= FLOOR);

    if (readout) {
      const failing = ranked.filter((r) => r.ratio < FLOOR).length;
      readout.textContent =
        `frame ${String(frame + 1).padStart(3, '0')} · best ${best.ratio.toFixed(1)}:1 · ` +
        `worst ${worst.ratio.toFixed(1)}:1 · ${failing} of ${SLOTS.length} slots below ${FLOOR}:1`;
    }
    slider.setAttribute(
      'aria-valuetext',
      `frame ${frame + 1}, best slot ${best.slot.name} at ${best.ratio.toFixed(1)} to 1`,
    );
  };

  slider.addEventListener('input', render);
  window.addEventListener('resize', render);
  return { render, surface };
}
