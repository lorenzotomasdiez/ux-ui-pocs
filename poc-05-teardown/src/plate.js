/*
 * plate.js - The renderer that refuses to touch the picture.
 *
 * Every renderer before this one treats the frame as raw material.
 *
 *   dither.js    quantises it to one bit
 *   halftone.js  screens it through four rotated dot grids
 *   warp.js      smears it along the scroll velocity
 *   focus.js     grades it the way a colourist grades a hero shot
 *
 * focus.js was already an argument against the first three: proof 04's image is
 * evidence, so the treatment has to be reversible. This one goes the rest of the
 * way, because proof 05's image is not evidence either. It is a finished piece
 * of work by somebody else - art directed, typeset, colour picked - and there is
 * no treatment that improves it and no treatment that is not a falsification.
 * A contrast bump moves its plate. Saturation moves its brand blue. Unsharp puts
 * halos on burned-in type.
 *
 * So this renderer does exactly three things, none of which alters a pixel of
 * the artwork:
 *
 *   1. CONTAIN, not cover. Nothing is cropped, ever. Every other proof crops
 *      freely because its footage has no edges that mean anything. This one has
 *      a headline set flush left at 6% and a signature at the bottom, and a
 *      crop would be an edit.
 *
 *   2. EDGE EXTENSION. Contain leaves letterbox bands, and those bands are the
 *      frame's own outermost row or column continued out to the canvas edge,
 *      rather than a flat fill. See the shader for why a flat fill was not good
 *      enough and what this costs.
 *
 *   3. PLATE SUBSTITUTION. Pixels near the frame's own background colour are
 *      pulled onto the page's current ground.
 *
 *      Both of those are moving values. The frame's background is measured per
 *      frame at extraction time, because the ad uses two of them and switches
 *      in a single frame. The page's ground chases it, deliberately late, so a
 *      whole document does not flick white for a sixtieth of a second.
 *
 *      In the steady state the two agree and this does nothing at all, which is
 *      the normal case and the point: the picture has no boundary anywhere, no
 *      letterbox, no card, no edge. During the half second either side of a
 *      change they disagree, and without this there would be a rectangle of the
 *      frame's new colour sitting on the page's old one. Closing that gap is
 *      the entire job.
 *
 * On the tolerance, the only tuned number in the file. The plate is roughly
 * (0.965, 0.965, 0.957) and the whitest thing inside the artwork is a document
 * surface at pure white, 0.066 away in RGB. Substituting up to 0.040 keeps a
 * comfortable margin under that, so the worst case is a plate pixel that does
 * not get substituted rather than a hole punched in a white card. Those failure
 * modes are not remotely symmetric: the first is invisible whenever ground and
 * plate agree, the second is a visible tear. The same margin is what keeps the
 * white type in the film's dark passage from being eaten when the ground is
 * near-black.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform vec2  uResolution;
uniform vec2  uContain;      // fraction of the canvas the frame occupies
uniform vec3  uGroundTop;    // the page's live background, at the top edge
uniform vec3  uGroundBottom; // ... and at the bottom. Equal for a flat plate.
uniform vec3  uPlateTop;     // the frame's own background, at its top edge
uniform vec3  uPlateBottom;  // ... and at its bottom
uniform float uTolIn;        // distance below which substitution is total
uniform float uTolOut;       // distance above which the source passes through
uniform float uSubstitute;   // 0 = off, 1 = full

void main() {
  vec2 screen = gl_FragCoord.xy / uResolution;

  /*
   * Contain, and the letterbox bands are the frame's own edge continued rather
   * than a flat fill.
   *
   * A flat fill was the obvious version and it worked everywhere except the one
   * place it mattered. Six of the film's seven segments sit on a flat colour, so
   * any reasonable sample of the background matches them exactly. The seventh is
   * a near-black GRADIENT, and no single colour matches a gradient: the band
   * above the frame came out lighter than the frame's top edge and the band
   * below came out darker than its bottom, which put two horizontal seams across
   * the one passage the whole mechanism exists to make seamless.
   *
   * Extending the edge costs one clamp. It is exactly right for a gradient, it
   * is exactly right for a flat plate, and it is the only version that needs no
   * assumption about what the background is.
   *
   * The honest caveat: this invents pixels beside the artwork. It never alters a
   * pixel OF the artwork, and continuing what the edge is already doing is a
   * smaller invention than approximating it with a flat colour, but it is an
   * invention. It also assumes the artwork does not run into the letterbox edge,
   * which is true of this film and not of footage in general - an image touching
   * that edge smears out across the page.
   */
  vec2 uv = clamp((screen - 0.5) / uContain + 0.5, 0.0, 1.0);
  uv.y = 1.0 - uv.y;   /* uv.y now runs 0 at the frame's top to 1 at its bottom */

  vec3 col = texture2D(uTex, uv).rgb;

  /* Both backgrounds are vertical two-stop ramps rather than single colours,
     which costs one mix each and is what lets the film's closing gradient be
     matched instead of approximated. On a flat plate the stops are equal and
     both of these collapse to the constant they were before. */
  vec3 ground = mix(uGroundTop, uGroundBottom, 1.0 - screen.y);
  vec3 plate  = mix(uPlateTop, uPlateBottom, uv.y);

  /* Plate substitution. Soft-edged on purpose: the ad's light passages carry a
     very shallow vignette, a couple of levels across the whole frame, and a hard
     threshold would draw a contour line through it. */
  float m = 1.0 - smoothstep(uTolIn, uTolOut, distance(col, plate));
  gl_FragColor = vec4(mix(col, ground, m * uSubstitute), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'shader compile failed');
  }
  return shader;
}

export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class PlateRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = {
      plate: '#f6f6f4',
      tolIn: 0.010,
      tolOut: 0.040,
      substitute: 1,
      ...options,
    };

    const start = options.ground || this.opts.plate;
    this.groundTop = hexToRgb(start);
    this.groundBottom = hexToRgb(start);
    this.plateKey = '';
    this.source = null;
    this.sourceAspect = 1120 / 700;

    const gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });

    this.gl = gl;
    this.mode = gl ? 'webgl' : '2d';
    if (!gl) {
      /*
       * The best 2D fallback in the set, and not by accident. Contain and the
       * ground fill are both plain canvas operations, so the only thing lost is
       * the plate substitution - which is invisible whenever ground and plate
       * agree, i.e. for 86% of this flight. Proof 03's fallback loses its entire
       * premise. This one loses one dark passage's worth of polish.
       */
      this.ctx2d = canvas.getContext('2d');
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'program link failed');
    }
    gl.useProgram(program);
    this.program = program;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    this.u = {};
    for (const name of ['uTex', 'uResolution', 'uContain', 'uGroundTop',
                        'uGroundBottom', 'uPlateTop', 'uPlateBottom',
                        'uTolIn', 'uTolOut', 'uSubstitute']) {
      this.u[name] = gl.getUniformLocation(program, name);
    }

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform3fv(this.u.uPlateTop, hexToRgb(this.opts.plate));
    gl.uniform3fv(this.u.uPlateBottom, hexToRgb(this.opts.plate));
    gl.uniform1f(this.u.uTolIn, this.opts.tolIn);
    gl.uniform1f(this.u.uTolOut, this.opts.tolOut);
  }

  resize(cssWidth, cssHeight, dpr) {
    const w = Math.max(1, Math.round(cssWidth * dpr));
    const h = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width === w && this.canvas.height === h) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.gl) this.gl.viewport(0, 0, w, h);
    return true;
  }

  setSource(bitmap) {
    if (!bitmap || bitmap === this.source) return;
    this.source = bitmap;
    this.sourceAspect = bitmap.width / bitmap.height;
    if (!this.gl) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
  }

  /* Takes the same two hex strings the page writes into its own CSS custom
     properties, so canvas and document are painting from one source of truth.
     Anything less shows up as a seam along the frame's edge. */
  setGround(topHex, bottomHex) {
    this.groundTop = hexToRgb(topHex);
    this.groundBottom = hexToRgb(bottomHex);
  }

  /* The current frame's own background at its top and bottom edges, measured at
     extraction time and read out of the manifest. Neither a constant nor a
     single value: the source this was built for uses two different backgrounds
     across the clip and a vertical gradient within one passage of it. */
  setPlate(topHex, bottomHex) {
    const key = topHex + bottomHex;
    if (key === this.plateKey) return;
    this.plateKey = key;
    if (!this.gl) return;
    this.gl.uniform3fv(this.u.uPlateTop, hexToRgb(topHex));
    this.gl.uniform3fv(this.u.uPlateBottom, hexToRgb(bottomHex));
  }

  /* Fraction of the canvas the contained frame occupies, in each axis. */
  containScale() {
    const a = this.canvas.width / this.canvas.height;
    return a > this.sourceAspect ? [this.sourceAspect / a, 1] : [1, a / this.sourceAspect];
  }

  render() {
    const { width: w, height: h } = this.canvas;
    const fit = this.containScale();

    if (!this.gl) return this.render2d(fit);
    if (!this.source) return;

    const gl = this.gl;
    gl.uniform2f(this.u.uResolution, w, h);
    gl.uniform2f(this.u.uContain, fit[0], fit[1]);
    gl.uniform3fv(this.u.uGroundTop, this.groundTop);
    gl.uniform3fv(this.u.uGroundBottom, this.groundBottom);
    gl.uniform1f(this.u.uSubstitute, this.opts.substitute);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render2d(fit) {
    const ctx = this.ctx2d;
    const { width: w, height: h } = this.canvas;
    const css = (c) => `rgb(${c[0] * 255} ${c[1] * 255} ${c[2] * 255})`;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, css(this.groundTop));
    grad.addColorStop(1, css(this.groundBottom));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    if (!this.source) return;

    const src = this.source;
    const dw = w * fit[0];
    const dh = h * fit[1];
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    /* The same edge extension the shader does, as three blits: the frame, then
       its outermost row or column stretched into each band. */
    if (dy > 0.5) {
      ctx.drawImage(src, 0, 0, src.width, 1, 0, 0, w, Math.ceil(dy));
      ctx.drawImage(src, 0, src.height - 1, src.width, 1, 0, Math.floor(dy + dh), w, Math.ceil(dy) + 1);
    }
    if (dx > 0.5) {
      ctx.drawImage(src, 0, 0, 1, src.height, 0, dy, Math.ceil(dx), dh);
      ctx.drawImage(src, src.width - 1, 0, 1, src.height, Math.floor(dx + dw), dy, Math.ceil(dx) + 1, dh);
    }
    ctx.drawImage(src, dx, dy, dw, dh);
  }
}
