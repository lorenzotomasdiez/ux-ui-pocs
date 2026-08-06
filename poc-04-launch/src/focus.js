/*
 * focus.js - A deliberately NON-destructive renderer.
 *
 * This is the inversion that makes proof 04 worth building.
 *
 * In proofs 01, 02 and 03 the image is decoration, so destroying it IS the
 * effect: one-bit dither, four-colour halftone, velocity smear. Nothing is lost
 * when the source disappears into the treatment, because the source was never
 * carrying an argument.
 *
 * On a product launch page the image is evidence. It is a screen recording, a
 * device shot, a person using the thing. Whatever the footage was proving has
 * to survive the treatment, or the page has spent its entire payload budget
 * destroying its own proof.
 *
 * So the shader here does only what a colourist would do to a hero shot:
 *
 *   - a slow push-in, so scroll reads as approach rather than as playback
 *   - a focus region that stays fully sharp and fully saturated
 *   - the surround dimmed and desaturated, never blurred, so attention has a
 *     target without the frame acquiring an obviously synthetic edge
 *   - a brand tint applied as a lift, not as a remap, so hue survives
 *   - the tonal ceiling the whole set keeps rediscovering
 *
 * Every one of those is reversible in the sense that matters: turn the uniforms
 * to zero and you get the footage back, unharmed. That is not true of any other
 * renderer in this repo, and it is the point.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform vec2  uResolution;
uniform vec2  uCover;
uniform float uZoom;        // 1.0 = no push-in
uniform vec2  uFocus;       // focal point in 0..1 screen space
uniform float uFocusInner;  // radius held fully sharp and saturated
uniform float uFocusOuter;  // radius by which the surround treatment is full
uniform float uDim;         // how far the surround darkens
uniform float uDesat;       // how far the surround desaturates
uniform float uContrast;
uniform float uCeiling;     // luminance cap, see note below
uniform vec3  uTint;

vec2 toUv(vec2 p) {
  /* object-fit: cover, then the push-in, both about the frame centre so a zoom
     never slides the subject out of shot. */
  vec2 t = (p - 0.5) * uCover / uZoom + 0.5;
  t.y = 1.0 - t.y;
  return t;
}

void main() {
  vec2 screen = gl_FragCoord.xy / uResolution;
  vec3 col = texture2D(uTex, clamp(toUv(screen), 0.0, 1.0)).rgb;

  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
  col *= uTint;

  /* Distance is measured in units of the SHORT axis so the focus region stays
     circular on any aspect ratio. Measuring in normalised screen space would
     make it an ellipse that stretches with the viewport. */
  float aspect = uResolution.x / uResolution.y;
  vec2 d = screen - uFocus;
  d.x *= aspect;
  float falloff = smoothstep(uFocusInner, uFocusOuter, length(d));

  /* Surround treatment: darken and desaturate, never blur. A blurred surround
     needs multiple taps and, worse, it announces itself as a post effect. Dim
     plus desaturate reads as depth of field and lighting, which is what the eye
     already expects from a camera. */
  float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(grey), falloff * uDesat);
  col *= 1.0 - falloff * uDim;

  /* Cap the image below the type colour. Proof 01 hit this, proof 03 hit it
     again, and it is the one rule the whole set keeps rediscovering: adding
     scrim on top does not fix it, because the problem is the ratio and not the
     amount of darkening. */
  col *= uCeiling;

  gl_FragColor = vec4(col, 1.0);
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

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class FocusRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = {
      focusInner: 0.16,
      focusOuter: 0.62,
      /*
       * These two numbers pull in opposite directions and the split between
       * them is the whole design of this renderer.
       *
       * `dim` darkens the SURROUND, and it has to clear the type by a margin
       * that holds for the brightest frame in the sequence, not the average
       * one. This clip's third segment is a white studio, so it sets the floor.
       *
       * `ceiling` caps EVERYTHING, focus region included, and it is therefore
       * the wrong lever for legibility. Tuned against a blazing synthetic clip
       * it sat at 0.68, and against real footage that buried the evidence: the
       * demo the video exists to show went muddy while the copy gained nothing,
       * because the copy sits in the surround and the surround is `dim`'s job.
       *
       * So the ceiling is now only doing what it was named for, keeping the
       * brightest highlights below the type colour, and the contrast work
       * happens in the surround where the reading is.
       */
      dim: 0.62,
      desat: 0.5,
      contrast: 1.04,
      ceiling: 0.86,
      tint: '#ffffff',
      ...options,
    };

    this.zoom = 1;
    this.focus = [0.5, 0.5];
    this.source = null;
    this.sourceAspect = 16 / 9;

    const gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });

    this.gl = gl;
    this.mode = gl ? 'webgl' : '2d';
    if (!gl) {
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
    for (const name of ['uTex', 'uResolution', 'uCover', 'uZoom', 'uFocus',
                        'uFocusInner', 'uFocusOuter', 'uDim', 'uDesat',
                        'uContrast', 'uCeiling', 'uTint']) {
      this.u[name] = gl.getUniformLocation(program, name);
    }

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform3fv(this.u.uTint, hexToRgb(this.opts.tint));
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

  setFraming(zoom, focusX, focusY) {
    this.zoom = zoom;
    this.focus[0] = focusX;
    this.focus[1] = focusY;
  }

  render() {
    if (!this.source) return;
    const { width: w, height: h } = this.canvas;
    const canvasAspect = w / h;
    const cover = canvasAspect > this.sourceAspect
      ? [1, this.sourceAspect / canvasAspect]
      : [canvasAspect / this.sourceAspect, 1];

    if (!this.gl) return this.render2d(cover);

    const gl = this.gl;
    gl.uniform2f(this.u.uResolution, w, h);
    gl.uniform2f(this.u.uCover, cover[0], cover[1]);
    gl.uniform1f(this.u.uZoom, this.zoom);
    /* uFocus is in GL screen space, whose origin is bottom-left. */
    gl.uniform2f(this.u.uFocus, this.focus[0], 1 - this.focus[1]);
    gl.uniform1f(this.u.uFocusInner, this.opts.focusInner);
    gl.uniform1f(this.u.uFocusOuter, this.opts.focusOuter);
    gl.uniform1f(this.u.uDim, this.opts.dim);
    gl.uniform1f(this.u.uDesat, this.opts.desat);
    gl.uniform1f(this.u.uContrast, this.opts.contrast);
    gl.uniform1f(this.u.uCeiling, this.opts.ceiling);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /*
   * The 2D fallback loses less here than anywhere else in the set, which is a
   * direct consequence of the treatment being non-destructive: correct framing
   * and the push-in survive, only the focus grading is gone. Proof 03's fallback
   * loses its entire premise; this one loses a grade.
   */
  render2d(cover) {
    const ctx = this.ctx2d;
    const { width: w, height: h } = this.canvas;
    const sw = (this.source.width * cover[0]) / this.zoom;
    const sh = (this.source.height * cover[1]) / this.zoom;
    ctx.drawImage(
      this.source,
      (this.source.width - sw) / 2, (this.source.height - sh) / 2, sw, sh,
      0, 0, w, h,
    );
  }
}
