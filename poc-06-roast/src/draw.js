/*
 * draw.js - The renderer, and it is this short on purpose.
 *
 * Proof 01 quantised to one bit through an ordered dither. Proof 02 built four
 * rotated CMYK halftone screens. Proof 03 displaced UVs by a velocity field.
 * Proof 04 graded and vignetted. Proof 05 ran a fragment shader that emulated
 * object-fit, extended the frame's edge pixels into the letterbox, and
 * substituted every pixel near the frame's own plate for the page's ground.
 *
 * This one calls drawImage.
 *
 * That is the finding, not an omission. Proof 06 moved all of its intelligence
 * out of the renderer and into the LAYOUT: the page measures the film and
 * decides where type can stand, and once it has done that there is nothing left
 * for a shader to fix. Every earlier renderer in this set was, in the end,
 * doing damage control for a placement decision made by eye.
 *
 * A consequence worth stating plainly: this is the first proof in the set with
 * no WebGL path and therefore no WebGL fallback to get wrong. There is no
 * context to lose, no shader to fail to compile, no uniform to leave stale. On
 * a machine with a blocklisted GPU it renders identically rather than nearly.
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
 * multiplying coordinates at each call site, because the type positions in this
 * proof come out of a solver in normalised frame space and get converted once.
 * Two coordinate systems is already one more than anybody wants; three is where
 * the off-by-a-DPR bugs live.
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
       canvas, and a 3x backing store on a phone is pure heap for no pixels. */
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
   * Paint one frame. The background fill is pure black rather than the page's
   * ambient: the stage is a defined object with its own edge, and letting the
   * page colour leak into the letterbox would blur exactly the boundary this
   * proof draws on purpose. In practice the fill is invisible, because the
   * stage element is sized to the film's aspect ratio and there is no letterbox
   * to fill on any viewport this page has been through.
   */
  paint(bitmap) {
    const { ctx } = this;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.css.w, this.css.h);
    if (!bitmap) return;
    const r = this.rect;
    ctx.drawImage(bitmap, r.x, r.y, r.w, r.h);
  }
}
