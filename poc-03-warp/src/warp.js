/*
 * warp.js - Velocity-driven displacement renderer.
 *
 * Proofs 01 and 02 both map scroll POSITION to a frame and leave it at that.
 * The surface differs; the input does not. This one adds a second input:
 * scroll VELOCITY, which nothing in the frame sequence encodes.
 *
 * Three things read off it:
 *   - a lateral wave, so the sheet ripples while it is being dragged
 *   - a directional smear along the scroll axis, which is motion blur
 *   - a chromatic split, red leading and blue trailing, like a fast pan
 *
 * All three collapse to zero when the scroll settles, so a still page is a
 * clean image and only a moving one is distressed. That is the whole idea: the
 * page reacts to how you scroll, not just to where you have scrolled.
 *
 * Tap count is compiled in because GLSL ES 1.0 requires constant loop bounds,
 * so the mobile tier gets a cheaper shader rather than a branch.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision highp float;

uniform sampler2D uTex;
uniform vec2  uResolution;
uniform vec2  uCover;
uniform vec2  uMouse;
uniform float uVelocity;   // signed, roughly -1 .. 1
uniform float uPhase;      // scroll-derived, drives the wave without a clock
uniform float uWave;       // lateral ripple amplitude
uniform float uSmear;      // motion blur length
uniform float uSplit;      // chromatic aberration distance
uniform float uLensRadius;
uniform float uLens;
uniform float uContrast;
uniform float uVignette;
uniform float uCeiling;    // luminance cap, see the note in site.css
uniform vec3  uTint;

#define TAPS %TAPS%

vec2 toUv(vec2 p) {
  vec2 t = (p - 0.5) * uCover + 0.5;
  t.y = 1.0 - t.y;
  return t;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float v = uVelocity;
  float speed = abs(v);

  /* Lateral ripple. Two frequencies beat against each other so the wave never
     looks like a single clean sine, which would read as a filter rather than
     as the sheet flexing. */
  float w = sin(uv.y * 9.0 + uPhase) * 0.6 + sin(uv.y * 21.0 - uPhase * 1.7) * 0.4;
  uv.x += w * uWave * v;

  /* A pointer-local bulge, also scaled by speed: standing still, the cursor
     does nothing. The page is only deformable while it is in motion. */
  vec2 toMouse = (gl_FragCoord.xy - uMouse) / uResolution.y;
  float md = length(toMouse);
  float bulge = uLens * speed * (1.0 - smoothstep(0.0, uLensRadius / uResolution.y, md));
  uv += normalize(toMouse + 1e-6) * bulge * 0.06;

  vec2 smearDir = vec2(0.0, 1.0) * uSmear * v;
  vec2 splitDir = vec2(0.0, 1.0) * uSplit * v;

  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float t = float(i) / float(TAPS - 1) - 0.5;
    vec2 off = smearDir * t;
    float weight = 1.0 - abs(t) * 1.1;
    sum.r += texture2D(uTex, clamp(toUv(uv + off + splitDir), 0.0, 1.0)).r * weight;
    sum.g += texture2D(uTex, clamp(toUv(uv + off), 0.0, 1.0)).g * weight;
    sum.b += texture2D(uTex, clamp(toUv(uv + off - splitDir), 0.0, 1.0)).b * weight;
    total += weight;
  }
  vec3 col = sum / total;

  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
  col *= uTint;

  /* Tonal ceiling. This clip runs from near-black to near-white across the
     flight, and the copy is near-white. Without a cap the bright half of the
     footage reaches the type colour and the text disappears into it - the exact
     failure proof 01 hit. Capping luminance is a straight multiply that keeps
     hue intact, and it does what no amount of extra scrim can. */
  col *= uCeiling;

  float vig = 1.0 - uVignette * smoothstep(0.30, 0.95, distance(uv, vec2(0.5)));
  col *= vig;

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

export class WarpRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = {
      taps: 5,
      wave: 0.020,
      smear: 0.085,
      split: 0.008,
      lensRadius: 260,
      lens: 1,
      contrast: 1.06,
      vignette: 0.5,
      ceiling: 0.62,
      tint: '#ffffff',
      ...options,
    };

    this.mouse = { x: -9999, y: -9999 };
    this.velocity = 0;
    this.phase = 0;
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

    const frag = FRAG.replace('%TAPS%', String(Math.max(2, this.opts.taps | 0)));

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, frag));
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
    for (const name of ['uTex', 'uResolution', 'uCover', 'uMouse', 'uVelocity', 'uPhase',
                        'uWave', 'uSmear', 'uSplit', 'uLensRadius', 'uLens',
                        'uContrast', 'uVignette', 'uCeiling', 'uTint']) {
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

  setMotion(velocity, phase) {
    this.velocity = velocity;
    this.phase = phase;
  }

  setMouse(xCss, yCss, dpr) {
    this.mouse.x = xCss * dpr;
    this.mouse.y = (this.canvas.height / dpr - yCss) * dpr;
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
    gl.uniform1f(this.u.uVelocity, this.velocity);
    gl.uniform1f(this.u.uPhase, this.phase);
    gl.uniform1f(this.u.uWave, this.opts.wave);
    gl.uniform1f(this.u.uSmear, this.opts.smear);
    gl.uniform1f(this.u.uSplit, this.opts.split);
    gl.uniform1f(this.u.uLensRadius, this.opts.lensRadius * dpr);
    gl.uniform1f(this.u.uLens, this.opts.lens);
    gl.uniform1f(this.u.uContrast, this.opts.contrast);
    gl.uniform1f(this.u.uVignette, this.opts.vignette);
    gl.uniform1f(this.u.uCeiling, this.opts.ceiling);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* Undistorted fallback: correct framing, no velocity response at all. */
  render2d(cover) {
    const ctx = this.ctx2d;
    const { width: w, height: h } = this.canvas;
    const sw = this.source.width * cover[0];
    const sh = this.source.height * cover[1];
    ctx.drawImage(
      this.source,
      (this.source.width - sw) / 2, (this.source.height - sh) / 2, sw, sh,
      0, 0, w, h,
    );
  }
}
