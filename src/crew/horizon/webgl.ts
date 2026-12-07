/**
 * The CREW black hole, as a fragment shader.
 *
 * It keeps the physics of the original canvas simulation and adds real
 * lensing:
 *  - Kepler-paced disk flow (angular speed ∝ r^-1.5), so the inner disk races
 *    the outer;
 *  - a brighter, whiter approaching side (relativistic beaming, ∝ D³);
 *  - a black shadow ringed by a thin photon ring;
 *  - the far side of the disk lensed over the top of the shadow;
 *  - a slow ±3% breath;
 *  - the backdrop (starfield + CREW mark or a piece's print) bent by a
 *    point-mass lens into an Einstein ring.
 *
 * No three.js: one full-screen triangle and one texture. Context loss is
 * handled by the caller (see Horizon.tsx), which rebuilds on restore.
 */
const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRs;
uniform float uTime;
uniform float uTilt;
uniform sampler2D uBg;
uniform vec3 uHot;
uniform vec3 uWarm;

const float RIN = 1.6;
const float ROUT = 5.4;
const float EINSTEIN = 2.35;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 11.7;
    a *= 0.5;
  }
  return v;
}

vec3 background(vec2 px) {
  vec2 uv = px / uRes;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)
    return vec3(0.043, 0.031, 0.071);
  return texture2D(uBg, uv).rgb;
}

// Emission of the disk at radius R (in shadow radii) and angle phi.
float disk(float R, float phi) {
  if (R < RIN * 0.9 || R > ROUT) return 0.0;
  float omega = 0.62 * pow(R, -1.5);
  float a = phi - uTime * omega;
  vec2 orbit = vec2(cos(a), sin(a));
  float streak = fbm(orbit * 2.6 + vec2(R * 2.9, R * 1.3));
  float fine = noise(orbit * 9.0 + R * 7.0);
  float edge = smoothstep(RIN * 0.9, RIN * 1.18, R) *
               (1.0 - smoothstep(ROUT * 0.55, ROUT, R));
  float temperature = pow(RIN / R, 1.7);
  return edge * temperature * (0.35 + 1.05 * streak + 0.25 * fine);
}

vec3 glow(float intensity) {
  vec3 c = mix(uWarm, uHot, clamp(intensity * 1.1, 0.0, 1.0));
  c += vec3(1.0, 0.97, 0.9) * smoothstep(0.85, 1.8, intensity) * 0.6;
  return c * intensity;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 p = (px - uCenter) / uRs;
  float r = length(p);

  // Point-mass lens: sample the backdrop where the light really came from.
  float bend = (EINSTEIN * EINSTEIN) / max(r * r, 0.0004);
  vec2 source = p * (1.0 - bend);
  vec3 base = background(uCenter + source * uRs);
  float shadow = 1.0 - smoothstep(0.985, 1.02, r);
  base *= 1.0 - shadow;

  vec3 light = vec3(0.0);

  // Far side of the disk, lensed up and over the shadow.
  if (r > 1.0 && r < 2.7) {
    float ring = 1.0 - smoothstep(1.05, 2.7, r);
    float upper = 0.3 + 0.7 * smoothstep(-0.25, 0.85, p.y / r);
    float R2 = RIN + (r - 1.0) * 2.4;
    float phi2 = atan(p.y, p.x) + 3.14159;
    light += glow(disk(R2, phi2) * ring * upper * 0.75);
  }

  // The disk itself, tilted toward the viewer. Its near half (below the
  // centre) crosses in front of the shadow; the far half hides behind it.
  vec2 q = vec2(p.x, p.y / uTilt);
  float R = length(q);
  if (R < ROUT) {
    float phi = atan(q.y, q.x);
    float doppler = clamp(1.0 - 0.55 * (q.x / max(R, 0.001)), 0.25, 1.9);
    float emission = disk(R, phi) * doppler * doppler * doppler * 0.42;
    float visible = p.y < 0.0 ? 1.0 : 1.0 - shadow;
    light += glow(emission) * visible;
  }

  // Photon ring.
  float photon = exp(-pow((r - 1.035) / 0.02, 2.0));
  light += uHot * photon * 1.15 + vec3(1.0) * photon * 0.35;

  light = 1.0 - exp(-light * 1.35);
  gl_FragColor = vec4(base + light, 1.0);
}
`;

export type HoleColours = { hot: [number, number, number]; warm: [number, number, number] };

export type GlState = {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  texture: WebGLTexture;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? "shader compile failed");
  }
  return shader;
}

export function createGl(canvas: HTMLCanvasElement): GlState | null {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  try {
    const program = gl.createProgram();
    if (!program) return null;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!buffer || !texture) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const uniforms: GlState["uniforms"] = {};
    for (const name of [
      "uRes",
      "uCenter",
      "uRs",
      "uTime",
      "uTilt",
      "uBg",
      "uHot",
      "uWarm",
    ])
      uniforms[name] = gl.getUniformLocation(program, name);
    gl.uniform1i(uniforms.uBg, 0);
    return { gl, program, buffer, texture, uniforms };
  } catch {
    return null;
  }
}

export function uploadBackdrop(state: GlState, source: HTMLCanvasElement) {
  const { gl, texture } = state;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
}

export function drawGl(
  state: GlState,
  frame: {
    width: number;
    height: number;
    centre: readonly [number, number];
    radius: number;
    time: number;
    tilt: number;
    colours: HoleColours;
  },
) {
  const { gl, uniforms } = state;
  gl.viewport(0, 0, frame.width, frame.height);
  gl.uniform2f(uniforms.uRes, frame.width, frame.height);
  // GL's origin is bottom-left; the centre arrives top-left based.
  gl.uniform2f(
    uniforms.uCenter,
    frame.centre[0] * frame.width,
    (1 - frame.centre[1]) * frame.height,
  );
  gl.uniform1f(uniforms.uRs, frame.radius);
  gl.uniform1f(uniforms.uTime, frame.time);
  gl.uniform1f(uniforms.uTilt, frame.tilt);
  gl.uniform3fv(uniforms.uHot, frame.colours.hot);
  gl.uniform3fv(uniforms.uWarm, frame.colours.warm);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeGl(state: GlState | null) {
  if (!state) return;
  const { gl } = state;
  if (!gl.isContextLost()) {
    gl.deleteTexture(state.texture);
    gl.deleteBuffer(state.buffer);
    gl.deleteProgram(state.program);
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
}
