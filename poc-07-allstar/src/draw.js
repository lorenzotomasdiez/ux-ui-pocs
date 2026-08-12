/*
 * draw.js - The renderer. Carried unchanged from study 06, which called
 * drawImage and stopped, and there is still nothing here for a shader to do.
 *
 * One thing this study does need that 06 did not: the stage moves. The reel
 * scales and slides the frame between its three acts, and the naive way to do
 * that is to redraw the frame at a new rect every tick, which repaints 313,000
 * pixels to express a transform. Instead the canvas paints its frame at a fixed
 * rect and the ELEMENT is transformed in CSS, off the main thread. The rect
 * below is therefore in the canvas's own space and has nothing to say about
 * where on the page the canvas ends up.
 */

/* The rectangle a source of `aspect` occupies when contained in w x h. */
export function containedRect(w, h, aspect) {
  const boxAspect = w / h;
  const width = boxAspect > aspect ? h * aspect : w;
  const height = boxAspect > aspect ? h : w / aspect;
  return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}

/*
 * A canvas kept at device resolution, with a CSS-pixel drawing space.
 *
 * The scale is applied via setTransform on every resize rather than by
 * multiplying coordinates at each call site, because the layer positions in
 * this study come out of a probe in normalised frame space and get converted
 * once. Two coordinate systems is already one more than anybody wants.
 */
export class Surface {
  constructor(canvas, aspect) {
    this.canvas = canvas;
    this.aspect = aspect;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
    this.css = { w: 0, h: 0 };
  }

  /* Returns true if the backing store actually changed size. */
  resize() {
    const box = this.canvas.getBoundingClientRect();
    /* Cap at 2. Beyond that the frames themselves are the limit, not the
       canvas, and a 3x backing store on a phone is pure heap for no pixels.
       On this study the frames run out first in any case: the source is 752
       pixels wide and a 1440px stage is already showing it at 1.9x. */
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(box.width * dpr);
    const h = Math.round(box.height * dpr);
    if (!w || !h) return false;
    this.css = { w: box.width, h: box.height };
    this.rect = containedRect(box.width, box.height, this.aspect);
    if (this.canvas.width === w && this.canvas.height === h) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  /*
   * Paint one frame. The fill is the film's own near-black rather than the
   * page's, so that on a viewport whose aspect does not match the clip's there
   * is no visible seam where the frame ends: the letterbox and the frame's
   * background are the same colour to within a couple of levels.
   */
  paint(bitmap, ground = '#0a0a0a') {
    const { ctx } = this;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, this.css.w, this.css.h);
    if (!bitmap) return;
    const r = this.rect;
    ctx.drawImage(bitmap, r.x, r.y, r.w, r.h);
  }
}
