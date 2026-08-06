/*
 * dither.js - WebGL ordered-dither renderer.
 *
 * Draws one frame of the sequence to a full-screen quad and quantises it to two
 * tones through an 8x8 Bayer matrix. The dither is applied at render time rather
 * than baked into the frames, which means:
 *   - the frames stay ordinary grayscale JPEGs (small, cacheable)
 *   - cell size, contrast and tint are live parameters
 *   - the cursor can locally refine the dither without touching the assets
 *
 * Falls back to a plain 2D canvas if WebGL is unavailable.
 */

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform vec2  uResolution;   // drawing-buffer size in device pixels
uniform vec2  uCover;        // uv scale that emulates object-fit: cover
uniform vec2  uMouse;        // cursor in device pixels, y-up
uniform float uCell;         // base dither cell size, device pixels
uniform float uLensRadius;   // cursor lens radius, device pixels
uniform float uLens;         // 0..1 lens strength
uniform float uContrast;
uniform float uVignette;
uniform vec3  uInk;
uniform vec3  uPaper;

varying vec2 vUv;

/* Compact ordered-dither. bayer2 is the 2x2 base case; each wrapper folds one
   more octave in, giving the 4x4 and 8x8 matrices without an indexed array
   (GLSL ES 1.0 cannot index a const array with a varying expression). */
float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x * 0.5 + a.y * a.y * 0.75);
}
float bayer4(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(a * 0.5) * 0.25 + bayer2(a); }

void main() {
  /* Cell size shrinks near the cursor, so the image gains detail under the
     pointer without any change to the underlying frame. */
  float d = distance(gl_FragCoord.xy, uMouse);
  float lens = uLens * (1.0 - smoothstep(0.0, uLensRadius, d));
  float cell = max(1.0, uCell * mix(1.0, 0.4, lens));

  /* Snap to the cell grid before sampling, so one texel decision drives the
     whole cell. Sampling per-pixel would alias the dither into noise. */
  vec2 grid = floor(gl_FragCoord.xy / cell);
  vec2 uv   = (grid * cell + cell * 0.5) / uResolution;

  vec2 tuv = (uv - 0.5) * uCover + 0.5;
  tuv.y = 1.0 - tuv.y;

  float luma = texture2D(uTex, clamp(tuv, 0.0, 1.0)).r;
  luma = clamp((luma - 0.5) * uContrast + 0.5, 0.0, 1.0);

  /* Radial falloff keeps the frame edges dark so DOM text stays legible. */
  float vig = 1.0 - uVignette * smoothstep(0.35, 0.95, distance(uv, vec2(0.5)));
  luma *= vig;
  luma += lens * 0.10;

  float threshold = bayer8(grid);
  float bit = step(threshold, luma);

  gl_FragColor = vec4(mix(uInk, uPaper, bit), 1.0);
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

export class DitherRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = {
      cell: 2.4,
      lensRadius: 190,
      lens: 1,
      contrast: 1.15,
      vignette: 0.72,
      /* The image tops out well below the type colour (--paper, #efe9dd) on
         purpose. If the brightest dither cell matches the headline, no amount of
         scrim rescues the contrast - the type has to sit above the image's
         entire tonal range, not fight the top of it. */
      ink: '#09090a',
      paper: '#a49c8f',
      ...options,
    };

    this.mouse = { x: -9999, y: -9999 };
    this.source = null;
    this.sourceAspect = 16 / 9;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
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
    for (const name of ['uTex', 'uResolution', 'uCover', 'uMouse', 'uCell',
                        'uLensRadius', 'uLens', 'uContrast', 'uVignette', 'uInk', 'uPaper']) {
      this.u[name] = gl.getUniformLocation(program, name);
    }

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform3fv(this.u.uInk, hexToRgb(this.opts.ink));
    gl.uniform3fv(this.u.uPaper, hexToRgb(this.opts.paper));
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

  setMouse(xCss, yCss, dpr) {
    this.mouse.x = xCss * dpr;
    this.mouse.y = (this.canvas.height / dpr - yCss) * dpr; // gl_FragCoord is y-up
  }

  clearMouse() {
    this.mouse.x = -9999;
    this.mouse.y = -9999;
  }

  render(dpr) {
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
    gl.uniform2f(this.u.uMouse, this.mouse.x, this.mouse.y);
    gl.uniform1f(this.u.uCell, this.opts.cell * dpr);
    gl.uniform1f(this.u.uLensRadius, this.opts.lensRadius * dpr);
    gl.uniform1f(this.u.uLens, this.opts.lens);
    gl.uniform1f(this.u.uContrast, this.opts.contrast);
    gl.uniform1f(this.u.uVignette, this.opts.vignette);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* Undithered fallback: correct framing and tone, no quantisation. */
  render2d(cover) {
    const ctx = this.ctx2d;
    const { width: w, height: h } = this.canvas;
    const sw = this.source.width * cover[0];
    const sh = this.source.height * cover[1];
    ctx.filter = `grayscale(1) contrast(${this.opts.contrast})`;
    ctx.drawImage(
      this.source,
      (this.source.width - sw) / 2, (this.source.height - sh) / 2, sw, sh,
      0, 0, w, h,
    );
  }
}
