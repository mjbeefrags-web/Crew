/**
 * The CREW black hole, as a fragment shader: a Schwarzschild ray tracer.
 *
 * Geometric units, G = c = M = 1. Every pixel follows its photon backwards
 * from a distant observer along the exact null geodesic of a non-spinning
 * black hole. The orbit equation u'' + u = 3Mu² (u = 1/r) is integrated in
 * its Cartesian form, a = -3 M h² x / r⁵ with h = |x × v| conserved, using
 * velocity Verlet with steps that shrink near the hole. Nothing below is
 * painted in by hand:
 *  - the shadow is every ray that falls through the horizon (r = 2M); its
 *    edge lands at the critical impact parameter b = 3√3 M ≈ 5.196 M;
 *  - the photon ring, the far side of the disk arching over the shadow and
 *    the thin secondary image under it are rays that crossed the disk plane
 *    on their way round;
 *  - the backdrop is sampled where escaping rays actually point, so it bends
 *    into an Einstein ring.
 *
 * The disk is a thin Novikov–Thorne disk from the innermost stable circular
 * orbit (r = 6M) outwards: local flux F ∝ r⁻³(1 − √(r_in/r)), Keplerian
 * angular velocity Ω = √(M/r³) (exact in Schwarzschild coordinate time).
 * The light reaching us is shifted by
 *   g = √(1 − 3M/r) / (1 − Ω λ),   λ = photon L_z / E,
 * which carries both Doppler shift and gravitational redshift; intensity
 * goes as g⁴ and colour follows the observed temperature g·T, so the
 * approaching (right) side is brighter and whiter, the receding side dim
 * and red.
 *
 * The screen is calibrated in shadow radii (uRs pixels each), so the shadow
 * and Einstein ring sit where the page layouts expect them. No three.js: one
 * full-screen triangle and one texture. Context loss is handled by the
 * caller (see Horizon.tsx), which rebuilds on restore.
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
uniform vec2 uShift;
uniform sampler2D uBg;
uniform vec3 uHot;
uniform vec3 uWarm;

// Geometry, in units of M.
const float HORIZON = 2.0;          // event horizon, r = 2M
const float B_CRIT = 5.196152;      // shadow edge, b = 3√3 M
const float R_IN = 6.0;             // innermost stable circular orbit
const float R_OUT = 15.0;
const float R_PEAK = 8.166667;      // flux peak, (49/36) r_in
const float START = 40.0;           // where rays begin, in front of the hole
const float SOURCE = 37.3;          // backdrop plane: Einstein ring ≈ 2.35 shadows
const float TIME_SCALE = 15.0;      // M of coordinate time per second: ISCO laps in ~6 s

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

// Novikov–Thorne flux, normalised to 1 at its peak.
float flux(float r) {
  float f = (1.0 - sqrt(R_IN / r)) / (r * r * r);
  float peak = (1.0 - sqrt(R_IN / R_PEAK)) / (R_PEAK * R_PEAK * R_PEAK);
  return max(f / peak, 0.0);
}

// Observed temperature to glowing gas: a smooth run from ember through the
// identity's warm and hot tones to white-hot (the realistic look).
vec3 ramp(float t) {
  vec3 ember = mix(vec3(0.55, 0.12, 0.3), uWarm, 0.45);
  vec3 c = mix(ember, uWarm, smoothstep(0.1, 0.5, t));
  c = mix(c, uHot, smoothstep(0.45, 0.9, t));
  c = mix(c, vec3(1.0, 0.98, 0.94), smoothstep(0.9, 1.4, t));
  return c;
}

// Swirl strokes and soft gas, carried round at the Keplerian rate. Two
// copies run half a cycle apart and crossfade, so the shear of a disk
// whose inside outruns its outside never winds them into static.
float swirlAt(float rh, float phi, float t) {
  float omega = pow(rh, -1.5);
  float a = phi - omega * t;
  vec2 orbit = vec2(cos(a), sin(a));
  float R = rh / B_CRIT;
  float gas = fbm(orbit * 2.6 + vec2(R * 2.9, R * 1.3));
  float fine = noise(orbit * 9.0 + R * 7.0);
  return gas * 1.0 + fine * 0.25;
}
float swirl(float rh, float phi, float t) {
  const float PERIOD = 14.0 * TIME_SCALE;
  float t1 = mod(t, PERIOD);
  float t2 = mod(t + PERIOD * 0.5, PERIOD);
  float w = abs(t1 / PERIOD * 2.0 - 1.0);
  return mix(swirlAt(rh, phi, t1), swirlAt(rh, phi, t2), 1.0 - w);
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRs;   // shadow radii
  vec2 B = p * B_CRIT;                          // impact parameter, in M
  float b = length(B);
  float px = B_CRIT / uRs;                      // one screen pixel, in M

  // Camera frame: x right, y up, z away from the observer. The disk is
  // tilted so its normal leans toward us (cos i = uTilt). It turns so its
  // right side comes toward the observer: the bright, beamed side stays
  // clear of the copy, which sits on the left of every layout.
  float cosI = uTilt;
  float sinI = sqrt(1.0 - cosI * cosI);
  vec3 normal = vec3(0.0, sinI, -cosI);
  vec3 spin = normal;
  vec3 e1 = vec3(1.0, 0.0, 0.0);
  vec3 e2 = cross(spin, e1);

  vec3 pos = vec3(B, -START);
  vec3 vel = vec3(0.0, 0.0, 1.0);
  float h2 = b * b;
  // Photon angular momentum about the spin axis per unit energy. x × v is
  // conserved under a central force; the photon travels opposite to the
  // traced ray, hence the sign.
  float lambda = -dot(vec3(B.y, -B.x, 0.0), spin);

  vec3 light = vec3(0.0);
  float through = 1.0;
  bool captured = false;
  float flicker = 1.0 + 0.04 * sin(uTime * 0.7) + 0.025 * sin(uTime * 1.9 + 1.3);
  float t = uTime * TIME_SCALE;
  // Anti-aliasing width at the disk, a little wider for its foreshortening.
  float edgeW = px * 2.5;

  for (int i = 0; i < 220; i++) {
    float r = length(pos);
    if (r < HORIZON) { captured = true; break; }
    if (pos.z > SOURCE) break;
    float dt = clamp(0.05 * (r - 1.6), 0.02, 4.0);
    vec3 acc = -3.0 * h2 * pos / (r * r * r * r * r);
    vec3 vHalf = vel + 0.5 * dt * acc;
    vec3 next = pos + dt * vHalf;
    float rn = length(next);
    vel = vHalf + 0.5 * dt * (-3.0 * h2 * next / (rn * rn * rn * rn * rn));

    float s0 = dot(pos, normal);
    float s1 = dot(next, normal);
    if (s0 * s1 < 0.0) {
      vec3 hit = mix(pos, next, s0 / (s0 - s1));
      float rh = length(hit);
      float body = smoothstep(R_IN - edgeW, R_IN + edgeW, rh) * (1.0 - smoothstep(R_OUT * 0.5, R_OUT, rh));
      if (body > 0.0) {
        float omega = pow(rh, -1.5);
        float g = sqrt(1.0 - 3.0 / rh) / (1.0 - omega * lambda);
        float phi = atan(dot(hit, e2), dot(hit, e1));
        float F = flux(rh) * flicker;
        float g2 = g * g;
        float sw = swirl(rh, phi, t);
        // Brightness: the physical g⁴·F with the gas's streaks. A display
        // curve (like a camera's) eases the ~30:1 beaming contrast so the
        // receding side still glows; which side is brighter never changes.
        // Stronger streaks than before, so the rotation reads at a glance.
        float level = pow(F * g2 * g2 * (0.2 + 1.25 * sw), 0.7);
        // Colour follows the observed temperature g·T.
        float temperature = g * pow(F, 0.25) * (0.85 + 0.3 * sw);
        // Glowing gas, not a slab: where it is dim it thins out, so the
        // receding side and the outer disk let the sky through.
        float alpha = body * smoothstep(0.0, 0.35, level);
        light += through * ramp(temperature) * level * 1.9 * body;
        through *= 1.0 - 0.8 * alpha;
        if (through < 0.02) break;
      }
    }
    pos = next;
  }

  vec3 base = vec3(0.0);
  if (!captured) {
    // Project to the backdrop plane exactly (rays stop just past it, each a
    // little differently; reading where one stopped would step the image).
    vec3 dir = normalize(vel);
    vec2 src = pos.xy;
    if (dir.z > 0.0) src += dir.xy * ((SOURCE - pos.z) / dir.z);
    // The sky slides slowly behind the hole (and with the pointer, where the
    // page allows). The hole stays put; the lens turns that small slide into
    // arcs streaming round the Einstein ring. The slide fades with distance,
    // so the page's backdrop stays still and only the space the hole bends
    // moves: a gravity well, not a wobbling background.
    src += uShift * exp(-max(b - B_CRIT, 0.0) / 20.0);
    base = dir.z > 0.0 ? background(uCenter + (src / B_CRIT) * uRs) : vec3(0.043, 0.031, 0.071);
  }
  // The shadow is exact without the trace: a ray falls in when b < 3√3 M.
  // Drawn analytically, its edge is smooth at any resolution.
  float shadow = 1.0 - smoothstep(B_CRIT - px, B_CRIT + px, b);
  base *= 1.0 - shadow;

  // Ink: a dark line just inside the shadow edge, the photon ring as a crisp
  // cream line just outside, and a soft halo of the ring's light.
  float ringR = B_CRIT * 1.015;
  float photon = 1.0 - smoothstep(px * 0.6, px * 1.8, abs(b - ringR));
  float halo = exp(-max(b - ringR, 0.0) / 2.2) * step(B_CRIT, b) * 0.22;
  // Realistic glow for the gas; the ink ring stays crisp on top of it.
  light += through * uHot * halo;
  light = 1.0 - exp(-light * 1.4);
  vec3 colour = base * through + light;
  colour = mix(colour, vec3(1.0, 0.95, 0.86), photon * 0.85 * through);
  gl_FragColor = vec4(min(colour, vec3(1.0)), 1.0);
}
`;

export type HoleColours = {
  hot: [number, number, number];
  warm: [number, number, number];
};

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
      "uShift",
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
    /** Backdrop offset behind the hole, in units of M. */
    shift: readonly [number, number];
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
  gl.uniform2f(uniforms.uShift, frame.shift[0], frame.shift[1]);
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
