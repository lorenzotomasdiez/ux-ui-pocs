/*
 * halftone.js - WebGL CMYK halftone renderer.
 *
 * Where POC 1 quantises to two tones through a Bayer matrix, this reproduces
 * four-colour offset printing: the frame is separated into cyan, magenta,
 * yellow and black, each screen is rasterised as a grid of dots rotated to its
 * own angle, and the four are composited subtractively over paper.
 *
 * The rotation angles are the reason this looks like print rather than like a
 * pattern. Four grids at the same angle produce visible interference; the
 * traditional 15 / 75 / 0 / 45 degree offsets scatter that interference into
 * the rosette pattern you see on any magazine page under a loupe.
 *
 * Yellow sits at 0 degrees because it is the least visible ink, so its screen
 * is the one that can afford the axis-aligned angle.
 *
 * The scroll engine is identical to POC 1's. Only this file differs.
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
uniform float uCell;         // screen ruling: dot pitch in device pixels
uniform float uLensRadius;
uniform float uLens;
uniform float uContrast;
uniform float uVignette;
uniform float uSpread;       // dot gain, mimics ink bleeding into paper
uniform vec3  uPaper;
uniform vec3  uInkC;
uniform vec3  uInkM;
uniform vec3  uInkY;
uniform vec3  uInkK;

const float DEG = 0.017453292519943295;

vec2 rot(vec2 p, float a) {
  float s = sin(a), c = cos(a);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

vec2 toUv(vec2 fragPx) {
  vec2 uv = fragPx / uResolution;
  vec2 t = (uv - 0.5) * uCover + 0.5;
  t.y = 1.0 - t.y;
  return clamp(t, 0.0, 1.0);
}

/* RGB to CMYK. K is pulled out first (grey component replacement) so that
   neutral areas print with black ink instead of three-colour overprint, which
   is what real separation software does and what keeps the shadows clean. */
vec4 toCmyk(vec3 rgb) {
  float k = 1.0 - max(max(rgb.r, rgb.g), rgb.b);
  float d = 1.0 - k;
  if (d < 0.0001) return vec4(0.0, 0.0, 0.0, 1.0);
  return vec4((1.0 - rgb.r - k) / d, (1.0 - rgb.g - k) / d, (1.0 - rgb.b - k) / d, k);
}

/*
 * One screen. The fragment is rotated into the screen's own space, snapped to a
 * cell, and the image is sampled at that cell's centre - rotated back - so a
 * single value drives the whole dot. Sampling per-fragment would make each dot
 * a smear rather than a dot.
 *
 * Radius comes from sqrt(value) because ink coverage is an area, and area grows
 * with the square of the radius. Using the value directly makes midtones look
 * far too dark, which is the most common way this effect is got wrong.
 */
float screen(float angleDeg, int channel, vec2 fragPx, float cell) {
  float a = angleDeg * DEG;
  vec2 rotated = rot(fragPx, a) / cell;
  vec2 cellCentre = floor(rotated) + 0.5;
  vec2 samplePx = rot(cellCentre * cell, -a);

  vec4 cmyk = toCmyk(texture2D(uTex, toUv(samplePx)).rgb);
  float value = channel == 0 ? cmyk.x : channel == 1 ? cmyk.y : channel == 2 ? cmyk.z : cmyk.w;
  value = clamp((value - 0.5) * uContrast + 0.5, 0.0, 1.0);

  float dist = distance(rotated, cellCentre) * 2.0;
  float radius = sqrt(value) * 1.05;

  /* Antialias across roughly one device pixel of the cell. */
  float aa = max(uSpread, 1.4 / cell);
  return 1.0 - smoothstep(radius - aa, radius + aa, dist);
}

void main() {
  vec2 fragPx = gl_FragCoord.xy;

  /* The lens tightens the screen ruling near the cursor: a finer screen means
     more dots per inch, the same move a printer makes for a higher-quality
     stock. It reveals detail without touching the frame. */
  float d = distance(fragPx, uMouse);
  float lens = uLens * (1.0 - smoothstep(0.0, uLensRadius, d));
  float cell = max(2.0, uCell * mix(1.0, 0.45, lens));

  float c = screen(15.0, 0, fragPx, cell);
  float m = screen(75.0, 1, fragPx, cell);
  float y = screen( 0.0, 2, fragPx, cell);
  float k = screen(45.0, 3, fragPx, cell);

  /* Subtractive composite: each ink multiplies what is already on the sheet,
     exactly as overprinting does. Order matters visually, and K goes last. */
  vec3 sheet = uPaper;
  sheet *= mix(vec3(1.0), uInkC, c);
  sheet *= mix(vec3(1.0), uInkM, m);
  sheet *= mix(vec3(1.0), uInkY, y);
  sheet *= mix(vec3(1.0), uInkK, k);

  /* Light falloff toward the edges of the sheet, kept subtle: on white paper a
     heavy vignette reads as a mistake rather than as atmosphere. */
  vec2 uv = fragPx / uResolution;
  float vig = 1.0 - uVignette * smoothstep(0.45, 1.05, distance(uv, vec2(0.5)));
  sheet *= vig;

  gl_FragColor = vec4(sheet, 1.0);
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

export class HalftoneRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = {
      cell: 5.2,
      lensRadius: 210,
      lens: 1,
      contrast: 1.12,
      vignette: 0.16,
      spread: 0.06,
      /* Deliberately impure inks. Mathematically pure CMY reads as a colour
         wheel; real process inks are slightly dirty and that is most of what
         makes a printed page look printed. */
      paper: '#f4f0e4',
      inkC: '#1b9bd8',
      inkM: '#e0328c',
      inkY: '#f5d818',
      inkK: '#16141a',
      ...options,
    };

    this.mouse = { x: -9999, y: -9999 };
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
    for (const name of ['uTex', 'uResolution', 'uCover', 'uMouse', 'uCell', 'uLensRadius',
                        'uLens', 'uContrast', 'uVignette', 'uSpread',
                        'uPaper', 'uInkC', 'uInkM', 'uInkY', 'uInkK']) {
      this.u[name] = gl.getUniformLocation(program, name);
    }

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform3fv(this.u.uPaper, hexToRgb(this.opts.paper));
    gl.uniform3fv(this.u.uInkC, hexToRgb(this.opts.inkC));
    gl.uniform3fv(this.u.uInkM, hexToRgb(this.opts.inkM));
    gl.uniform3fv(this.u.uInkY, hexToRgb(this.opts.inkY));
    gl.uniform3fv(this.u.uInkK, hexToRgb(this.opts.inkK));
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
    gl.uniform1f(this.u.uCell, this.opts.cell * dpr);
    gl.uniform1f(this.u.uLensRadius, this.opts.lensRadius * dpr);
    gl.uniform1f(this.u.uLens, this.opts.lens);
    gl.uniform1f(this.u.uContrast, this.opts.contrast);
    gl.uniform1f(this.u.uVignette, this.opts.vignette);
    gl.uniform1f(this.u.uSpread, this.opts.spread);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* Unscreened fallback: correct framing and colour, no halftone. */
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
