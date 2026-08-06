/*
 * stills.js - The frame sequence used as something other than a flight.
 *
 * In proofs 01 to 04 the sequence belongs to the scrubber. It is loaded for the
 * scrubber, it is drawn by the scrubber, and when the scrubber's section ends
 * roughly six megabytes of decoded imagery sits in memory doing nothing for the
 * rest of the document.
 *
 * That is a waste, and on a page whose subject IS the sequence it is close to
 * absurd: the study spends four sections talking about specific moments in a
 * clip it already has every frame of, in memory, decoded.
 *
 * So the sequence is promoted to a document-level asset. Anything with a
 * `data-still` attribute names a position in the clip and gets that frame
 * drawn into it - the seven-up segment map, the figure at the end, and any
 * illustration a later section wants. Cost is one drawImage per figure per
 * resize. No extra network, no extra decode.
 *
 * Plain 2D canvas rather than the WebGL renderer, deliberately. These figures
 * sit on the page's normal ground, which is the ad's own plate, so plate
 * substitution would be a no-op and dragging a GL context into a thumbnail
 * would be cost with nothing bought. It also demonstrates the thing the
 * FrameSequence has quietly been all along: a source of bitmaps, indifferent to
 * what draws them.
 */

/*
 * Where the ad's rendered button sits inside the frame, normalised.
 *
 * Read off the drawn pixels rather than estimated: the figure's whole claim is
 * that the real control lands on the drawn one, and an eyeballed rectangle that
 * is two pixels out is a figure arguing against itself. Recovered by scanning
 * the decoded frame for the film's blue and taking the bounding box, which puts
 * this within one pixel at 1120 wide.
 */
export const BUTTON_RECT = { x: 0.3239, y: 0.4289, w: 0.3522, h: 0.1456 };

/* Fraction of a box a contained frame of `aspect` occupies, in each axis. */
function containScale(boxW, boxH, aspect) {
  const a = boxW / boxH;
  return a > aspect ? [aspect / a, 1] : [1, a / aspect];
}

export function mountStills({ sequence, root = document, ground = '#f6f6f4' }) {
  const figures = [...root.querySelectorAll('[data-still]')].map((canvas) => ({
    canvas,
    ctx: canvas.getContext('2d'),
    at: parseFloat(canvas.dataset.still),
    /* An element registered to the frame's contained rect rather than to the
       canvas box, so it tracks the letterbox instead of the container. */
    overlay: canvas.parentElement.querySelector('[data-registered]'),
  }));

  const drawOne = (fig) => {
    const rect = fig.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (fig.canvas.width !== w || fig.canvas.height !== h) {
      fig.canvas.width = w;
      fig.canvas.height = h;
    }

    const ctx = fig.ctx;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);

    const bitmap = sequence.get(fig.at * (sequence.count - 1));
    if (!bitmap) return;

    const [fx, fy] = containScale(w, h, bitmap.width / bitmap.height);
    const dw = w * fx;
    const dh = h * fy;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.drawImage(bitmap, dx, dy, dw, dh);

    if (fig.overlay) {
      /* Back to CSS pixels for the DOM element that has to sit on top. */
      const s = 1 / dpr;
      fig.overlay.style.left   = `${(dx + BUTTON_RECT.x * dw) * s}px`;
      fig.overlay.style.top    = `${(dy + BUTTON_RECT.y * dh) * s}px`;
      fig.overlay.style.width  = `${BUTTON_RECT.w * dw * s}px`;
      fig.overlay.style.height = `${BUTTON_RECT.h * dh * s}px`;
      fig.overlay.style.fontSize = `${BUTTON_RECT.h * dh * s * 0.34}px`;
    }
  };

  const drawAll = () => figures.forEach(drawOne);

  drawAll();
  window.addEventListener('resize', drawAll, { passive: true });
  return { redraw: drawAll };
}
