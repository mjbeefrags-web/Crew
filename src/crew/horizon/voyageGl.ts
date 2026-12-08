/**
 * The voyage: the CREW black hole seen from a camera that flies around it.
 *
 * The same Schwarzschild ray tracer as webgl.ts (geometric units, G = c =
 * M = 1; null geodesics from u'' + u = 3Mu², integrated as
 * a = -3 M h² x / r⁵ with velocity Verlet), but from a pinhole camera at a
 * finite position instead of a distant observer, so the lensing is right
 * from any viewpoint: above the disk, below it, beside the photon sphere.
 *
 * - The disk is a thin Novikov–Thorne disk in the plane z = 0, from the
 *   innermost stable circular orbit (6M), turning about +z at the
 *   Keplerian rate Ω = √(M/r³).
 * - Light from it is shifted by g = √(1 − 3M/r) / (1 − Ωλ) on its way out,
 *   and by 1/√(1 − 2M/r_cam) on the way down to a camera hovering at r_cam:
 *   the closer the camera, the bluer and brighter everything ahead.
 * - The photon ring is where rays skim the photon sphere (closest approach
 *   near 3M); the sky (stars and a nebula) is looked up in each escaping
 *   ray's final direction, so it stretches and rings as the camera moves.
 */
const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uUnit;
uniform float uStepScale;
uniform vec3 uCam;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uTanHalf;
uniform float uTime;
uniform float uFade;
uniform vec3 uHot;
uniform vec3 uWarm;

const float HORIZON = 2.0;
const float R_IN = 6.0;
const float R_OUT = 16.0;
const float R_PEAK = 8.166667;
const float TIME_SCALE = 15.0;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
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

// The sky: a purple nebula (triplanar, so it has no seams) and two layers of
// stars, looked up by direction.
vec3 sky(vec3 d) {
  vec3 w = abs(d);
  w /= (w.x + w.y + w.z);
  float n = fbm(d.yz * 2.2) * w.x + fbm(d.zx * 2.2 + 3.1) * w.y + fbm(d.xy * 2.2 + 7.3) * w.z;
  vec3 col = mix(vec3(0.025, 0.018, 0.05), vec3(0.2, 0.06, 0.28), smoothstep(0.42, 0.8, n));
  col += vec3(0.55, 0.12, 0.38) * pow(smoothstep(0.58, 0.9, n), 2.0) * 0.45;
  for (int l = 0; l < 2; l++) {
    float K = l == 0 ? 80.0 : 190.0;
    vec3 q = d * K;
    vec3 id = floor(q);
    vec3 f = fract(q) - 0.5;
    float h = hash3(id + float(l) * 17.0);
    vec3 off = vec3(hash3(id + 1.3), hash3(id + 2.7), hash3(id + 4.1)) - 0.5;
    float dist = length(f - off * 0.6);
    float star = step(l == 0 ? 0.9 : 0.78, h) * smoothstep(0.2, 0.0, dist);
    col += vec3(1.0, 0.95, 0.88) * star * (l == 0 ? 1.4 : 0.6) * (0.4 + 0.6 * h);
  }
  return col;
}

float flux(float r) {
  float f = (1.0 - sqrt(R_IN / r)) / (r * r * r);
  float peak = (1.0 - sqrt(R_IN / R_PEAK)) / (R_PEAK * R_PEAK * R_PEAK);
  return max(f / peak, 0.0);
}

vec3 ramp(float t) {
  vec3 ember = mix(vec3(0.55, 0.12, 0.3), uWarm, 0.45);
  vec3 c = mix(ember, uWarm, smoothstep(0.1, 0.5, t));
  c = mix(c, uHot, smoothstep(0.45, 0.9, t));
  c = mix(c, vec3(1.0, 0.98, 0.94), smoothstep(0.9, 1.4, t));
  return c;
}

float swirlAt(float rh, float phi, float t) {
  float omega = pow(rh, -1.5);
  float a = phi - omega * t;
  vec2 orbit = vec2(cos(a), sin(a));
  float R = rh / 5.196152;
  return fbm(orbit * 2.6 + vec2(R * 2.9, R * 1.3)) + noise(orbit * 9.0 + R * 7.0) * 0.25;
}
float swirl(float rh, float phi, float t) {
  const float PERIOD = 14.0 * TIME_SCALE;
  float t1 = mod(t, PERIOD);
  float t2 = mod(t + PERIOD * 0.5, PERIOD);
  float w = abs(t1 / PERIOD * 2.0 - 1.0);
  return mix(swirlAt(rh, phi, t1), swirlAt(rh, phi, t2), 1.0 - w);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy - uCenter) / uUnit;
  vec3 dir = normalize(uFwd + uTanHalf * (ndc.x * uRight + ndc.y * uUp));

  vec3 pos = uCam;
  vec3 vel = dir;
  vec3 hv = cross(pos, vel);
  float h2 = dot(hv, hv);
  // Photon L_z / E about the disk's axis (+z); it travels against the trace.
  float lambda = -hv.z;
  float rCam = length(uCam);
  float gCam = 1.0 / sqrt(max(1.0 - 2.0 / rCam, 0.06));
  float escape = max(rCam + 6.0, 60.0);

  vec3 light = vec3(0.0);
  float through = 1.0;
  bool captured = false;
  float rMin = 1e4;
  float t = uTime * TIME_SCALE;

  for (int i = 0; i < 300; i++) {
    float r = length(pos);
    rMin = min(rMin, r);
    if (r < HORIZON) { captured = true; break; }
    if (r > escape && dot(pos, vel) > 0.0) break;
    float dt = clamp(0.05 * uStepScale * (r - 1.6), 0.012, 3.0);
    vec3 acc = -3.0 * h2 * pos / (r * r * r * r * r);
    vec3 vHalf = vel + 0.5 * dt * acc;
    vec3 next = pos + dt * vHalf;
    float rn = length(next);
    vel = vHalf + 0.5 * dt * (-3.0 * h2 * next / (rn * rn * rn * rn * rn));

    if (pos.z * next.z < 0.0) {
      vec3 hit = mix(pos, next, pos.z / (pos.z - next.z));
      float rh = length(hit);
      float body = smoothstep(R_IN - 0.15, R_IN + 0.15, rh) * (1.0 - smoothstep(R_OUT * 0.5, R_OUT, rh));
      if (body > 0.0) {
        float omega = pow(rh, -1.5);
        float g = sqrt(1.0 - 3.0 / rh) / (1.0 - omega * lambda) * gCam;
        float F = flux(rh);
        float sw = swirl(rh, atan(hit.y, hit.x), t);
        float g2 = g * g;
        float level = pow(F * g2 * g2 * (0.2 + 1.25 * sw), 0.7);
        float temperature = g * pow(F, 0.25) * (0.85 + 0.3 * sw);
        float alpha = body * smoothstep(0.0, 0.35, level);
        light += through * ramp(temperature) * level * 1.9 * body;
        through *= 1.0 - 0.8 * alpha;
        if (through < 0.02) break;
      }
    }
    pos = next;
  }

  vec3 base = captured ? vec3(0.0) : sky(normalize(vel));
  // Rays that skimmed the photon sphere (closest approach near 3M) pile up
  // into the thin photon ring.
  if (!captured) {
    float ring = exp(-pow((rMin - 3.0) / 0.18, 2.0));
    light += through * mix(uHot, vec3(1.0, 0.96, 0.88), 0.5) * ring * 0.9 * gCam;
  }
  light = 1.0 - exp(-light * 1.4);
  vec3 colour = base * through + light;
  // A soft vignette, and the fall to black past the horizon.
  float vignette = 1.0 - 0.35 * dot(ndc * 0.6, ndc * 0.6);
  colour *= vignette * (1.0 - uFade);
  gl_FragColor = vec4(min(colour, vec3(1.0)), 1.0);
}
`;

export type VoyageGl = {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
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

export function createVoyageGl(canvas: HTMLCanvasElement): VoyageGl | null {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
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
    if (!buffer) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms: VoyageGl["uniforms"] = {};
    for (const name of [
      "uRes",
      "uUnit",
      "uCenter",
      "uStepScale",
      "uCam",
      "uRight",
      "uUp",
      "uFwd",
      "uTanHalf",
      "uTime",
      "uFade",
      "uHot",
      "uWarm",
    ])
      uniforms[name] = gl.getUniformLocation(program, name);
    return { gl, program, buffer, uniforms };
  } catch {
    return null;
  }
}

export type Vec3 = readonly [number, number, number];

export function drawVoyage(
  state: VoyageGl,
  frame: {
    width: number;
    height: number;
    /** Pixels per unit of the field of view (half the frame's shorter side, roughly). */
    unit: number;
    /** Where the view's centre sits, as a fraction of the height from the top. */
    centreY: number;
    /** Integration step multiplier: above 1 trades accuracy for speed. */
    stepScale: number;
    camera: {
      position: Vec3;
      right: Vec3;
      up: Vec3;
      forward: Vec3;
      tanHalf: number;
    };
    time: number;
    fade: number;
    hot: Vec3;
    warm: Vec3;
  },
) {
  const { gl, uniforms: u } = state;
  const { camera } = frame;
  gl.viewport(0, 0, frame.width, frame.height);
  gl.uniform2f(u.uRes, frame.width, frame.height);
  gl.uniform1f(u.uUnit, frame.unit);
  gl.uniform2f(u.uCenter, frame.width / 2, frame.height * (1 - frame.centreY));
  gl.uniform1f(u.uStepScale, frame.stepScale);
  gl.uniform3fv(u.uCam, camera.position);
  gl.uniform3fv(u.uRight, camera.right);
  gl.uniform3fv(u.uUp, camera.up);
  gl.uniform3fv(u.uFwd, camera.forward);
  gl.uniform1f(u.uTanHalf, camera.tanHalf);
  gl.uniform1f(u.uTime, frame.time);
  gl.uniform1f(u.uFade, frame.fade);
  gl.uniform3fv(u.uHot, frame.hot);
  gl.uniform3fv(u.uWarm, frame.warm);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeVoyageGl(state: VoyageGl | null) {
  if (!state) return;
  const { gl } = state;
  if (!gl.isContextLost()) {
    gl.deleteBuffer(state.buffer);
    gl.deleteProgram(state.program);
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
}

/* ------------------------------------------------------------------ */
/* The flight path                                                     */
/* ------------------------------------------------------------------ */

/** One stop on the path: distance (M), inclination from the disk's axis and
 *  azimuth (degrees), vertical field of view (degrees), roll (degrees). */
type Stop = {
  at: number;
  distance: number;
  inclination: number;
  azimuth: number;
  fov: number;
  roll: number;
  look: number;
};

// Four laps (each 360° of azimuth), each in its own plane, spiralling in;
// then straight down through the horizon.
export const FLIGHT: readonly Stop[] = [
  {
    at: 0.0,
    distance: 70,
    inclination: 82,
    azimuth: 0,
    fov: 30,
    roll: 0,
    look: 0,
  }, // as the hero sees it
  // Lap 1: rising over the disk.
  {
    at: 0.07,
    distance: 58,
    inclination: 62,
    azimuth: 120,
    fov: 34,
    roll: -6,
    look: 0,
  },
  {
    at: 0.14,
    distance: 48,
    inclination: 48,
    azimuth: 240,
    fov: 38,
    roll: -4,
    look: 0,
  },
  {
    at: 0.21,
    distance: 42,
    inclination: 58,
    azimuth: 360,
    fov: 40,
    roll: 0,
    look: 0,
  },
  // Lap 2: down through the plane and underneath.
  {
    at: 0.28,
    distance: 36,
    inclination: 96,
    azimuth: 480,
    fov: 44,
    roll: 8,
    look: 0,
  },
  {
    at: 0.35,
    distance: 32,
    inclination: 128,
    azimuth: 600,
    fov: 48,
    roll: 10,
    look: 0,
  },
  {
    at: 0.42,
    distance: 26,
    inclination: 120,
    azimuth: 720,
    fov: 50,
    roll: 4,
    look: 0,
  },
  // Lap 3: back up, skimming the disk edge on.
  {
    at: 0.49,
    distance: 21,
    inclination: 100,
    azimuth: 840,
    fov: 54,
    roll: -8,
    look: 4,
  },
  {
    at: 0.56,
    distance: 17,
    inclination: 86,
    azimuth: 960,
    fov: 58,
    roll: -10,
    look: 10,
  },
  {
    at: 0.63,
    distance: 14,
    inclination: 74,
    azimuth: 1080,
    fov: 62,
    roll: -4,
    look: 18,
  },
  // Lap 4: close and steep, turned aside to keep the edge of the dark in view.
  {
    at: 0.7,
    distance: 10,
    inclination: 64,
    azimuth: 1200,
    fov: 70,
    roll: 5,
    look: 36,
  },
  {
    at: 0.78,
    distance: 6.5,
    inclination: 70,
    azimuth: 1320,
    fov: 82,
    roll: 3,
    look: 54,
  },
  {
    at: 0.86,
    distance: 4.2,
    inclination: 76,
    azimuth: 1440,
    fov: 88,
    roll: 0,
    look: 60,
  },
  // The fall: turn to face it and go straight in.
  {
    at: 0.93,
    distance: 3.0,
    inclination: 82,
    azimuth: 1480,
    fov: 80,
    roll: 0,
    look: 12,
  },
  {
    at: 1.0,
    distance: 2.1,
    inclination: 86,
    azimuth: 1500,
    fov: 70,
    roll: 0,
    look: 0,
  },
];

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const DEG = Math.PI / 180;

function normalise(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Where the camera is at a point along the flight (0..1), looking at the hole. */
export function cameraAt(progress: number) {
  const p = Math.min(1, Math.max(0, progress));
  let index = 0;
  while (index < FLIGHT.length - 2 && p > FLIGHT[index + 1]!.at) index += 1;
  const a = FLIGHT[index]!;
  const b = FLIGHT[index + 1]!;
  const t = smoother((p - a.at) / (b.at - a.at));
  // Distance eases on a log scale: the dive feels even, not sudden at the end.
  const distance = Math.exp(
    lerp(Math.log(a.distance), Math.log(b.distance), t),
  );
  const inclination = lerp(a.inclination, b.inclination, t) * DEG;
  const azimuth = lerp(a.azimuth, b.azimuth, t) * DEG;
  const fov = lerp(a.fov, b.fov, t) * DEG;
  const roll = lerp(a.roll, b.roll, t) * DEG;
  // Close in, the shadow fills half the sky: turn aside to keep the bent
  // light at the edge of the dark in view.
  const look = lerp(a.look, b.look, t) * DEG;

  const position: Vec3 = [
    distance * Math.sin(inclination) * Math.cos(azimuth),
    distance * Math.sin(inclination) * Math.sin(azimuth),
    distance * Math.cos(inclination),
  ];
  const toHole = normalise([-position[0], -position[1], -position[2]]);
  const side = normalise(cross(toHole, [0, 0, 1]));
  const forward = normalise([
    toHole[0] * Math.cos(look) + side[0] * Math.sin(look),
    toHole[1] * Math.cos(look) + side[1] * Math.sin(look),
    toHole[2] * Math.cos(look) + side[2] * Math.sin(look),
  ]);
  const flatRight = normalise(cross(forward, [0, 0, 1]));
  const flatUp = cross(flatRight, forward);
  // Bank through the turns.
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const right: Vec3 = [
    flatRight[0] * c + flatUp[0] * s,
    flatRight[1] * c + flatUp[1] * s,
    flatRight[2] * c + flatUp[2] * s,
  ];
  const up: Vec3 = [
    flatUp[0] * c - flatRight[0] * s,
    flatUp[1] * c - flatRight[1] * s,
    flatUp[2] * c - flatRight[2] * s,
  ];
  const tanHalf = Math.tan(fov / 2);
  // Where the hole's centre lands on screen, in units of half the screen's
  // height from its centre (+x right, +y up), held to just past the edges.
  const depth = Math.max(
    0.05,
    toHole[0] * forward[0] + toHole[1] * forward[1] + toHole[2] * forward[2],
  );
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const hole: readonly [number, number] = [
    Math.max(-2.2, Math.min(2.2, dot(toHole, right) / depth / tanHalf)),
    Math.max(-1.2, Math.min(1.2, dot(toHole, up) / depth / tanHalf)),
  ];
  return { position, right, up, forward, tanHalf, distance, hole };
}
