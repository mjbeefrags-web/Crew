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
 * orbit (r = 6M) outwards with the relativistic Page–Thorne flux (zero at
 * 6M, peaking at 9.55M, Newtonian r⁻³(1 − √(r_in/r)) far out), Keplerian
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

import {
  createFullscreenGl,
  createFullscreenGlAsync,
  disposeFullscreenGl,
  type FullscreenGl,
} from "./fullscreenGl";
import { FLARE_GLSL, type Flare } from "./flare";
import { SKY_DRIFT, STARS_EXTENSION, STARS_GLSL } from "./stars";

const FRAGMENT = `${STARS_EXTENSION}
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRs;
uniform float uTime;
uniform float uTilt;
uniform vec2 uShift;
uniform sampler2D uBg;
uniform vec3 uHot;
uniform vec3 uWarm;
uniform float uPx;                  // buffer pixels per CSS pixel

// Geometry, in units of M.
const float HORIZON = 2.0;          // event horizon, r = 2M
const float B_CRIT = 5.196152;      // shadow edge, b = 3√3 M
const float R_IN = 6.0;             // innermost stable circular orbit
const float R_OUT = 15.0;
const float PT_NORM = 8726.81;      // Page–Thorne flux: makes its peak (9.55M) 1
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
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash3(i);
  float b = hash3(i + vec3(1.0, 0.0, 0.0));
  float c = hash3(i + vec3(0.0, 1.0, 0.0));
  float d = hash3(i + vec3(1.0, 1.0, 0.0));
  float e = hash3(i + vec3(0.0, 0.0, 1.0));
  float g = hash3(i + vec3(1.0, 0.0, 1.0));
  float h = hash3(i + vec3(0.0, 1.0, 1.0));
  float k = hash3(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
             mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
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

${STARS_GLSL}
// The stars at sky position src (CSS pixels from the hole). jx and jy are how
// far src moves from one CSS pixel to the next, right and up: see stars.ts.
vec3 starsAt(vec2 src, vec2 jx, vec2 jy) {
  float det = jx.x * jy.y - jx.y * jy.x;
  // On the Einstein ring itself the sky turns inside out between one pixel
  // and the next and its slope says nothing: no star is drawn in that hairline.
  float raw = 1.0 / max(abs(det), 1e-3);
  float gain = min(raw, 3.2) * (1.0 - smoothstep(4.0, 9.0, raw));
  if (gain < 0.03) return vec3(0.0);
  float inv = (det < 0.0 ? -1.0 : 1.0) / max(abs(det), 1e-3);
  // The whole sky turns together: stars are too far away for parallax.
  vec2 at = src - vec2(${SKY_DRIFT[0].toFixed(2)}, ${(-SKY_DRIFT[1]).toFixed(2)}) * uTime;
  vec3 sum = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float cell = l == 0 ? 190.0 : l == 1 ? 84.0 : 38.0;
    vec2 id = floor(at / cell);
    vec4 h = starRand(vec3(id, float(l) * 17.0 + 3.0));
    vec4 k = starRand(vec3(id + 91.7, float(l) * 29.0 + 5.0));
    if (k.x > 0.62) continue;
    vec2 d = (id + 0.5 + (h.xy - 0.5) * 0.5) * cell - at;
    vec2 px = vec2(jy.y * d.x - jy.x * d.y, jx.x * d.y - jx.y * d.x) * inv;
    float flux = l == 0 ? 0.45 + 0.55 * k.y * k.y : l == 1 ? 0.12 + 0.3 * k.y * k.y : 0.1 * k.y;
    sum += starLight(px, flux, h, gain, cell * 0.24, uTime);
  }
  return sum;
}

vec3 background(vec2 px) {
  vec2 uv = px / uRes;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)
    return vec3(0.043, 0.031, 0.071);
  return texture2D(uBg, uv).rgb;
}

// Page–Thorne (Novikov–Thorne) flux, 1 at its peak (r ≈ 9.55M), zero at
// the ISCO; the same formula as pageThorneFlux in geodesic.ts.
float flux(float r) {
  if (r <= R_IN) return 0.0;
  const float S3 = 1.7320508;
  const float X0 = 2.4494897;
  float x = sqrt(r);
  float L = x - X0 - 0.5 * S3 * log(((x - S3) * (X0 + S3)) / ((X0 - S3) * (x + S3)));
  return max(L / (pow(r, 2.5) * (r - 3.0)) * PT_NORM, 0.0);
}

// Observed temperature to glowing gas: a smooth run from ember through the
// identity's warm and hot tones to white-hot (the realistic look).
vec3 ramp(float t) {
  vec3 ember = mix(vec3(0.55, 0.12, 0.3), uWarm, 0.45);
  vec3 c = mix(ember, uWarm, smoothstep(0.1, 0.5, t));
  c = mix(c, uHot, smoothstep(0.45, 0.9, t));
  // Only the very hottest gas goes white; the rest keeps its colour.
  c = mix(c, vec3(1.0, 0.98, 0.94), smoothstep(1.05, 1.9, t));
  return c;
}

// The gas, in the frame turning with it (angle a = φ − Ωt, Ω = r^-3/2):
// large clumps, and thin filaments drawn out along the orbits (noise on a
// cylinder, periodic in angle, fine across radius) that the shear of a disk
// whose inside outruns its outside winds into long arcs. Two copies half a
// cycle apart crossfade, so the winding never turns them to static.
float gasAt(float rh, float phi, float t) {
  float a = phi - pow(rh, -1.5) * t;
  vec2 orbit = vec2(cos(a), sin(a));
  float R = rh / B_CRIT;
  float clumps = fbm(orbit * 2.6 + vec2(R * 2.9, R * 1.3));
  vec3 c = vec3(orbit * 1.7, log(rh) * 10.0);
  float strands = 0.0;
  float w = 0.5;
  for (int i = 0; i < 3; i++) {
    strands += w * (1.0 - abs(2.0 * noise3(c) - 1.0));
    c = c * vec3(2.05, 2.05, 2.3) + vec3(5.2, 1.3, 7.7);
    w *= 0.5;
  }
  float lanes = 0.72 + 0.28 * sin(log(rh) * 26.0 + clumps * 5.0);
  return (0.22 + 1.15 * clumps) * (0.35 + 1.1 * strands * strands) * lanes;
}
float gas(float rh, float phi, float t) {
  const float PERIOD = 14.0 * TIME_SCALE;
  float t1 = mod(t, PERIOD);
  float t2 = mod(t + PERIOD * 0.5, PERIOD);
  float w = abs(t1 / PERIOD * 2.0 - 1.0);
  return mix(gasAt(rh, phi, t1), gasAt(rh, phi, t2), 1.0 - w);
}

${FLARE_GLSL}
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

  // Velocity Verlet evaluates the acceleration at both ends of a step; the
  // end of one step is the start of the next, so r, the acceleration and the
  // height above the disk plane are carried over instead of recomputed (the
  // same values, about a third less work per step).
  float r = length(pos);
  vec3 acc = -3.0 * h2 * pos / (r * r * r * r * r);
  float s0 = dot(pos, normal);
  for (int i = 0; i < 220; i++) {
    if (r < HORIZON) { captured = true; break; }
    if (pos.z > SOURCE) break;
    float dt = clamp(0.05 * (r - 1.6), 0.02, 4.0);
    vec3 vHalf = vel + 0.5 * dt * acc;
    vec3 next = pos + dt * vHalf;
    float rn = length(next);
    vec3 accNext = -3.0 * h2 * next / (rn * rn * rn * rn * rn);
    vel = vHalf + 0.5 * dt * accNext;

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
        float density = gas(rh, phi, t) + flareAt(rh, phi, omega, TIME_SCALE);
        // Brightness: the physical g⁴·F times the gas. A display curve (like
        // a camera's) eases the ~30:1 beaming contrast so the receding side
        // still glows; which side is brighter never changes.
        float level = pow(F * g2 * g2 * density, 0.7);
        // Colour follows the observed temperature g·T.
        float temperature = g * pow(F, 0.25) * (0.88 + 0.22 * density);
        // Glowing gas, not a slab: thin where the gas is thin, so the far
        // side and the sky show through between the strands.
        float alpha = body * clamp(density * 0.75, 0.0, 0.92);
        light += through * ramp(temperature) * level * 2.6 * body;
        through *= 1.0 - alpha;
        if (through < 0.02) break;
      }
    }
    pos = next;
    r = rn;
    acc = accNext;
    s0 = s1;
  }

  vec3 base = vec3(0.0);
  // Project to the backdrop plane exactly (rays stop just past it, each a
  // little differently; reading where one stopped would step the image).
  vec3 dir = normalize(vel);
  vec2 src = pos.xy;
  if (dir.z > 0.0) src += dir.xy * ((SOURCE - pos.z) / dir.z);
  // In CSS pixels, with its change per CSS pixel. Derivatives have to be
  // taken here, where every pixel runs the same code.
  vec2 star = src / B_CRIT * uRs / uPx;
  vec2 jx = dFdx(star) * uPx;
  vec2 jy = dFdy(star) * uPx;
  if (!captured) {
    // The sky slides slowly behind the hole (and with the pointer, where the
    // page allows). The hole stays put; the lens turns that small slide into
    // arcs streaming round the Einstein ring. The slide fades with distance,
    // so the page's backdrop stays still and only the space the hole bends
    // moves: a gravity well, not a wobbling background.
    src += uShift * exp(-max(b - B_CRIT, 0.0) / 20.0);
    base = dir.z > 0.0 ? background(uCenter + (src / B_CRIT) * uRs) : vec3(0.043, 0.031, 0.071);
    if (dir.z > 0.0) base += starsAt(star, jx, jy) * smoothstep(0.35, 0.6, dir.z);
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
  // Tone map the brightness, not each channel, so bright gas keeps its
  // colour; only what is still past white rolls toward it.
  float lum = dot(light, vec3(0.2126, 0.7152, 0.0722));
  float mapped = 1.0 - exp(-lum * 1.8);
  light *= mapped / max(lum, 1e-4);
  float peak = max(max(light.r, light.g), light.b);
  light = mix(light / max(peak, 1.0), vec3(mapped), smoothstep(1.0, 2.2, peak) * 0.6);
  vec3 colour = base * through + light;
  colour = mix(colour, vec3(1.0, 0.95, 0.86), photon * 0.85 * through);
  gl_FragColor = vec4(min(colour, vec3(1.0)), 1.0);
}
`;

export type HoleColours = {
  hot: [number, number, number];
  warm: [number, number, number];
};

export type GlState = FullscreenGl & { texture: WebGLTexture };

const UNIFORMS = [
  "uRes",
  "uCenter",
  "uRs",
  "uTime",
  "uTilt",
  "uShift",
  "uBg",
  "uHot",
  "uWarm",
  "uPx",
  "uFlare",
] as const;

export function createGl(canvas: HTMLCanvasElement): GlState | null {
  return withTexture(
    createFullscreenGl(canvas, FRAGMENT, UNIFORMS, HERO_POWER),
  );
}

/**
 * The same, compiled off the main thread where the browser allows it. The
 * ray tracer takes the driver ~0.6 s to compile; done synchronously, that
 * froze the page (scrolling, the page curtain) on every page with a hole.
 */
export async function createGlAsync(
  canvas: HTMLCanvasElement,
): Promise<GlState | null> {
  return withTexture(
    await createFullscreenGlAsync(canvas, FRAGMENT, UNIFORMS, HERO_POWER),
  );
}

function withTexture(base: FullscreenGl | null): GlState | null {
  if (!base) return null;
  const { gl } = base;
  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(base.uniforms.uBg, 0);
  return { ...base, texture };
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
    /** Buffer pixels per CSS pixel. */
    pixel: number;
    centre: readonly [number, number];
    radius: number;
    time: number;
    tilt: number;
    /** Backdrop offset behind the hole, in units of M. */
    shift: readonly [number, number];
    colours: HoleColours;
    flare: Flare;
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
  gl.uniform1f(uniforms.uPx, frame.pixel);
  gl.uniform1f(uniforms.uTime, frame.time);
  gl.uniform1f(uniforms.uTilt, frame.tilt);
  gl.uniform2f(uniforms.uShift, frame.shift[0], frame.shift[1]);
  gl.uniform4fv(uniforms.uFlare, frame.flare);
  gl.uniform3fv(uniforms.uHot, frame.colours.hot);
  gl.uniform3fv(uniforms.uWarm, frame.colours.warm);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeGl(state: GlState | null) {
  disposeFullscreenGl(state, (gl) => state && gl.deleteTexture(state.texture));
}
/** Which graphics chip draws the hero, on machines with two. */
export const HERO_POWER: WebGLPowerPreference = "low-power";
