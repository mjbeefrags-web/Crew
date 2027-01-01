/**
 * The CREW black hole, as a fragment shader: exact Schwarzschild ray tracing.
 *
 * Geometric units, G = c = M = 1. Every pixel's photon is followed backwards
 * from a distant observer along the exact null geodesic of a non-spinning
 * black hole (u'' + u = 3u², u = 1/r). A path depends only on its impact
 * parameter b, so bend.ts follows them once, into a table; here each pixel
 * finds the angles at which its ray meets the disk's plane and looks up how
 * far out it is there. Any tilt and size, nothing traced per frame.
 *  - the shadow is every ray that falls in: b < 3√3 M ≈ 5.196 M;
 *  - the photon ring, the far side of the disk arching over the shadow and
 *    the thin secondary image under it are the second and third meetings;
 *  - the backdrop, the stars and whatever is falling in are read where
 *    escaping rays actually point, so they bend into an Einstein ring.
 *
 * The disk is a thin Novikov–Thorne disk from the innermost stable circular
 * orbit (r = 6M) outwards with the relativistic Page–Thorne flux (zero at
 * 6M, peaking at 9.55M, Newtonian r⁻³(1 − √(r_in/r)) far out), Keplerian
 * angular velocity Ω = √(M/r³) (exact in Schwarzschild coordinate time).
 * The light reaching us is shifted by
 *   g = √(1 − 3M/r) / (1 − Ω λ),   λ = photon L_z / E,
 * which carries both Doppler shift and gravitational redshift; intensity
 * goes as g⁴ and colour follows the observed temperature g·T, so the
 * approaching (right) side is brighter and whiter, the receding side dim.
 * Its gas is a picture painted from the five prints (scripts/paint-hole.py):
 * on Home the hole burns in their colours, because it ate them; elsewhere it
 * only says where the gas is, and the hole keeps the colour it was given.
 *
 * The screen is calibrated in shadow radii (uRs pixels each), so the shadow
 * and Einstein ring sit where the page layouts expect them. No three.js: one
 * full-screen triangle. Context loss is handled by the caller (see
 * Horizon.tsx), which rebuilds on restore.
 */

import {
  B_CRIT,
  B_FAR,
  B_WIDE,
  buildBend,
  CHI_MAX,
  PATHS_H,
  PATHS_W,
  SKY_W,
} from "./bend";
import {
  createFullscreenGl,
  createFullscreenGlAsync,
  disposeFullscreenGl,
  type FullscreenGl,
} from "./fullscreenGl";
import { FLARE_GLSL, type Flare } from "./flare";
import { SKY_DRIFT, STARS_EXTENSION, STARS_GLSL } from "./stars";

const FRAGMENT = `${STARS_EXTENSION}
#extension GL_EXT_shader_texture_lod : enable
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
uniform sampler2D uPaths;           // bend.ts
uniform sampler2D uSky;             // bend.ts
uniform sampler2D uGas;             // scripts/paint-hole.py
uniform sampler2D uThings;          // the same
uniform vec3 uHot;
uniform vec3 uWarm;
uniform float uPx;                  // buffer pixels per CSS pixel
uniform float uAte;                 // 1: burns in the prints' own colours
uniform vec3 uPickA;                // the print being pointed at, its colours
uniform vec3 uPickB;
uniform float uPicked;              // how far it has taken over
uniform vec3 uFlareTint;            // the last thing it ate
uniform vec4 uMeal[2];              // on the sky: where (M), size (M), alpha
uniform vec4 uMealAs[2];            // which one, its turn (cos, sin), flare

// Geometry, in units of M.
const float PI = 3.14159265;
const float B_CRIT = 5.196152;      // shadow edge, b = 3√3 M
const float R_IN = 6.0;             // innermost stable circular orbit
const float R_OUT = 15.0;
const float PT_NORM = 8726.81;      // Page–Thorne flux: makes its peak (9.55M) 1
const float TIME_SCALE = 15.0;      // M of coordinate time per second: ISCO laps in ~6 s
const vec3 SPACE = vec3(0.043, 0.031, 0.071);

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
  vec3 c = texture2D(uBg, clamp(uv, 0.0, 1.0)).rgb;
  vec2 past = max(-uv, uv - 1.0);
  return max(past.x, past.y) > 0.0 ? SPACE : c;
}

float wide(vec2 two) { return (two.x * 255.0 * 256.0 + two.y * 255.0) / 65535.0; }

// 1/r where the ray with impact parameter b has gone the angle chi round the
// hole, and how fast that changes with b: radiusAt in bend.ts.
vec2 pathAt(float b, float chi) {
  float x = b < B_CRIT
    ? 0.5 - 0.5 * sqrt((B_CRIT - b) / B_CRIT)
    : 0.5 + 0.5 * sqrt((b - B_CRIT) / ${(B_WIDE - B_CRIT).toFixed(6)});
  x = min(x, 1.0) * ${(PATHS_W - 1).toFixed(1)};
  float y = min(chi / ${CHI_MAX.toFixed(6)}, 1.0) * ${(PATHS_H - 1).toFixed(1)};
  float i = min(floor(x), ${(PATHS_W - 2).toFixed(1)});
  float j = floor(y);
  float row = (j + 0.5) / ${PATHS_H.toFixed(1)};
  vec4 a = texture2D(uPaths, vec2((i + 0.5) / ${PATHS_W.toFixed(1)}, row));
  vec4 c = texture2D(uPaths, vec2((i + 1.5) / ${PATHS_W.toFixed(1)}, row));
  float ua = mix(wide(a.rg), wide(a.ba), y - j) * 0.5;
  float uc = mix(wide(c.rg), wide(c.ba), y - j) * 0.5;
  // Columns are packed round the edge: how many M apart these two are.
  float s = abs(x / ${(PATHS_W - 1).toFixed(1)} - 0.5) * 2.0;
  float span = 4.0 * max(s, 0.002) * (b < B_CRIT ? B_CRIT : ${(B_WIDE - B_CRIT).toFixed(6)}) / ${(PATHS_W - 1).toFixed(1)};
  return vec2(mix(ua, uc, x - i), (uc - ua) / span);
}

// Where the sky seen at b really is, and how squarely it is met: skyAt.
vec2 skyAt(float b) {
  float s = sqrt(clamp((b - B_CRIT) / ${(B_FAR - B_CRIT).toFixed(6)}, 0.0, 1.0)) * ${(SKY_W - 1).toFixed(1)};
  float i = min(floor(s), ${(SKY_W - 2).toFixed(1)});
  vec4 a = texture2D(uSky, vec2((i + 0.5) / ${SKY_W.toFixed(1)}, 0.5));
  vec4 c = texture2D(uSky, vec2((i + 1.5) / ${SKY_W.toFixed(1)}, 0.5));
  float m = min(mix(wide(a.rg), wide(c.rg), s - i), 0.9999);
  return vec2(b - 4.0 * m / (1.0 - m), mix(wide(a.ba), wide(c.ba), s - i));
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


// The gas, in the frame turning with it (angle a = φ − Ωt, Ω = r^-3/2), read
// from the painted disk: how much of it there is, and whose colour it is.
// The shear of a disk whose inside outruns its outside winds it into long
// arcs; two copies half a cycle apart crossfade, so the winding never turns
// them to static. fine is the width of one pixel in M, measured outwards.
vec3 readGas(vec2 at, float lod) {
#ifdef GL_EXT_shader_texture_lod
  return texture2DLodEXT(uGas, at, lod).rgb;
#else
  return texture2D(uGas, at).rgb;
#endif
}
vec3 gasAt(float rh, float phi, float t, float fine) {
  float turn = (phi - pow(rh, -1.5) * t) / (2.0 * PI);
  float out1 = log(rh / R_IN) / ${Math.log(15 / 6).toFixed(6)};
  // How far a pixel reaches, across the strands and along them once wound.
  float across = fine / (rh * ${Math.log(15 / 6).toFixed(6)}) * 256.0;
  float along = 1.5 * pow(rh, -2.5) * t * fine / (2.0 * PI) * 1024.0;
  float lod = log2(max(max(across, along * 0.35), 1.0));
  vec3 c = readGas(vec2(turn, clamp(out1, 0.004, 0.996)), lod);
  // The same again, finer: threads within the strands.
  vec3 d = readGas(vec2(turn * 2.0 + 0.37, 1.0 - out1), lod + 0.6);
  float thread = max(d.r, max(d.g, d.b));
  return c * c * (0.62 + 0.75 * thread);
}
vec3 gas(float rh, float phi, float t, float fine) {
  const float PERIOD = 9.0 * TIME_SCALE;
  float t1 = mod(t, PERIOD);
  float t2 = mod(t + PERIOD * 0.5, PERIOD);
  float w = abs(t1 / PERIOD * 2.0 - 1.0);
  return mix(gasAt(rh, phi, t1, fine), gasAt(rh, phi, t2, fine), 1.0 - w);
}

// What is falling in, on the sky: the lens bends it like everything there.
vec4 mealAt(vec4 where, vec4 how, vec2 src, float reach) {
  if (where.w <= 0.0) return vec4(0.0);
  vec2 d = (src - where.xy) / where.z;
  d = vec2(d.x * how.y + d.y * how.z, d.y * how.y - d.x * how.z);
  if (abs(d.x) > 0.5 || abs(d.y) > 0.5) return vec4(0.0);
  vec2 uv = vec2((how.x + 0.5 + d.x) / 8.0, 0.5 + d.y);
#ifdef GL_EXT_shader_texture_lod
  vec4 c = texture2DLodEXT(uThings, uv, clamp(log2(reach / where.z * 128.0), 0.0, 4.0));
#else
  vec4 c = texture2D(uThings, uv);
#endif
  return c * where.w;
}

${FLARE_GLSL}
void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRs;   // shadow radii
  vec2 B = p * B_CRIT;                          // impact parameter, in M
  float b = max(length(B), 1e-3);
  vec2 side = B / b;
  float px = B_CRIT / uRs;                      // one screen pixel, in M

  // Camera frame: x right, y up, z away from the observer. The disk is
  // tilted so its normal leans toward us (cos i = uTilt). It turns so its
  // right side comes toward the observer: the bright, beamed side stays
  // clear of the copy, which sits on the left of every layout.
  float cosI = uTilt;
  float sinI = sqrt(1.0 - cosI * cosI);
  // Photon angular momentum about the spin axis per unit energy, conserved.
  float lambda = B.x * sinI;

  vec3 light = vec3(0.0);
  float through = 1.0;
  float flicker = 1.0 + 0.04 * sin(uTime * 0.7) + 0.025 * sin(uTime * 1.9 + 1.3);
  float t = uTime * TIME_SCALE;

  // The ray's own plane cuts the disk's at this angle, and every half turn on.
  float chi = atan(cosI, -side.y * sinI);
  if (b < ${B_WIDE.toFixed(1)}) {
    for (int k = 0; k < 3; k++) {
      vec2 path = pathAt(b, chi);
      float rh = 1.0 / max(path.x, 0.004);
      // How much of the disk one pixel covers here, measured outwards.
      float fine = px * max(abs(path.y) * rh * rh, 1.0);
      float edgeW = clamp(fine, px * 1.5, 3.0);
      float body = smoothstep(R_IN - edgeW, R_IN + edgeW, rh) * (1.0 - smoothstep(R_OUT * 0.5, R_OUT, rh));
      body *= min(1.0, 5.0 / fine);
      if (body > 0.002) {
        vec2 round1 = vec2(side.x * sin(chi), cos(chi) * sinI - side.y * sin(chi) * cosI);
        float phi = atan(round1.y, round1.x);
        float omega = pow(rh, -1.5);
        float g = sqrt(max(1.0 - 3.0 / rh, 0.0)) / (1.0 - omega * lambda);
        float F = flux(rh) * flicker;
        float g2 = g * g;
        vec3 paint = gas(rh, phi, t, fine);
        float much = max(paint.r, max(paint.g, paint.b));
        vec3 whose = paint / max(much, 1e-3);
        float flare = flareAt(rh, phi, omega, TIME_SCALE);
        float density = much * 2.1 + flare;
        whose = mix(whose, uFlareTint, flare / max(density, 1e-3));
        // The print being pointed at burns up and spreads; the rest make
        // room for it.
        vec3 kin = whose / max(length(whose), 1e-3);
        float asA = dot(kin, uPickA);
        float asB = dot(kin, uPickB);
        float near = smoothstep(0.93, 0.985, max(asA, asB));
        vec3 pick = asA > asB ? uPickA : uPickB;
        pick /= max(max(pick.r, max(pick.g, pick.b)), 1e-3);
        float taken = uPicked * uAte;
        whose = mix(whose, pick, 0.72 * taken);
        density *= mix(1.0, 0.4 + 1.3 * near, taken);
        // Brightness: the physical g⁴·F times the gas. A display curve (like
        // a camera's) eases the ~30:1 beaming contrast so the receding side
        // still glows; which side is brighter never changes.
        float level = pow(F * g2 * g2 * density, mix(0.7, 0.76, uAte)) * mix(1.0, 0.8, uAte);
        // Colour follows the observed temperature g·T.
        float temperature = g * pow(F, 0.25) * (0.88 + 0.22 * density);
        // The prints' colours keep their hue; heat only deepens or lightens
        // it, and only the very hottest gas goes near white.
        // The prints are ink, not neon: no colour quite at full strength.
        vec3 eaten = mix(whose, vec3(dot(whose, vec3(0.3, 0.5, 0.2))), 0.1) * mix(vec3(0.6, 0.42, 0.66), vec3(1.0), smoothstep(0.2, 0.7, temperature));
        eaten = mix(eaten, vec3(1.0, 0.97, 0.92), 0.7 * smoothstep(1.2, 2.0, temperature));
        vec3 colour = mix(ramp(temperature), eaten, uAte);
        // Glowing gas, not a slab: thin where the gas is thin, so the far
        // side and the sky show through between the strands.
        float alpha = body * clamp(density * mix(0.75, 2.2, uAte), 0.0, mix(0.92, 0.985, uAte));
        light += through * colour * level * 2.6 * body;
        through *= 1.0 - alpha;
      }
      chi += PI;
    }
  }

  // In CSS pixels, with its change per CSS pixel. Derivatives have to be
  // taken here, where every pixel runs the same code.
  vec2 sky = skyAt(b);
  vec2 src = side * sky.x;
  vec2 star = src / B_CRIT * uRs / uPx;
  vec2 jx = dFdx(star) * uPx;
  vec2 jy = dFdy(star) * uPx;
  vec3 base = vec3(0.0);
  if (b > B_CRIT) {
    // The sky slides slowly behind the hole (and with the pointer, where the
    // page allows). The hole stays put; the lens turns that small slide into
    // arcs streaming round the Einstein ring. The slide fades with distance,
    // so the page's backdrop stays still and only the space the hole bends
    // moves: a gravity well, not a wobbling background.
    float reach = max(length(jx), length(jy)) * B_CRIT / uRs;
    vec4 a = mealAt(uMeal[0], uMealAs[0], src, reach);
    vec4 c = mealAt(uMeal[1], uMealAs[1], src, reach);
    src += uShift * exp(-max(b - B_CRIT, 0.0) / 20.0);
    base = sky.y > 0.02 ? background(uCenter + (src / B_CRIT) * uRs) : SPACE;
    base += starsAt(star, jx, jy) * smoothstep(0.35, 0.6, sky.y);
    float shown = smoothstep(0.2, 0.45, sky.y);
    base = base * (1.0 - a.a * shown) + a.rgb * shown;
    base = base * (1.0 - c.a * shown) + c.rgb * shown;
  }
  // The shadow is exact: a ray falls in when b < 3√3 M.
  float shadow = 1.0 - smoothstep(B_CRIT - px, B_CRIT + px, b);
  base *= 1.0 - shadow;

  // The photon ring: a thin bright line just outside the shadow, stronger on
  // the side coming at us, and a soft halo of the disk's light around it.
  float ringR = B_CRIT * 1.012;
  float line = max(px, 0.6 * px * uPx);
  float photon = 1.0 - smoothstep(line * 0.35, line * 1.25, abs(b - ringR));
  photon *= 0.62 + 0.3 * side.x;
#ifdef GL_EXT_shader_texture_lod
  vec3 about = texture2DLodEXT(uGas, vec2(atan(side.y, side.x) / (2.0 * PI) - uTime * 0.012, 0.3), 5.0).rgb;
#else
  vec3 about = vec3(0.75, 0.35, 0.6);
#endif
  float grey = dot(about, vec3(0.3333));
  about = max(vec3(grey) + (about - grey) * 1.5, 0.0);
  about = mix(uHot, about / max(max(about.r, max(about.g, about.b)), 0.2), uAte);
  float flat1 = length(vec2(B.x, B.y * 1.7));
  float halo = exp(-max(b - ringR, 0.0) / 2.2) * step(B_CRIT, b) * 0.2
    + uAte * 0.075 * exp(-abs(flat1 - 10.0) / 5.0) * smoothstep(B_CRIT, B_CRIT + 2.0, b);
  light += through * about * halo;
  // Tone map the brightness, not each channel, so bright gas keeps its
  // colour; only what is still past white rolls toward it.
  float lum = dot(light, vec3(0.2126, 0.7152, 0.0722));
  float mapped = 1.0 - exp(-lum * 1.8);
  light *= mapped / max(lum, 1e-4);
  float peak = max(max(light.r, light.g), light.b);
  light = mix(light / max(peak, 1.0), vec3(mapped), smoothstep(1.0, 2.2, peak) * mix(0.6, 0.4, uAte));
  vec3 colour = base * through + light;
  colour = mix(colour, mix(vec3(1.0, 0.95, 0.86), about, 0.25 * uAte), photon * through);
  // One part in 255 of grain: the slow gradients round it never show steps.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(min(colour, vec3(1.0)) + (grain - 0.5) / 255.0, 1.0);
}
`;

export type HoleColours = {
  hot: [number, number, number];
  warm: [number, number, number];
};

type Textures = {
  bg: WebGLTexture;
  paths: WebGLTexture;
  sky: WebGLTexture;
  gas: WebGLTexture;
  things: WebGLTexture;
};
export type GlState = FullscreenGl & { textures: Textures };

const UNIFORMS = [
  "uRes",
  "uCenter",
  "uRs",
  "uTime",
  "uTilt",
  "uShift",
  "uBg",
  "uPaths",
  "uSky",
  "uGas",
  "uThings",
  "uHot",
  "uWarm",
  "uPx",
  "uAte",
  "uPickA",
  "uPickB",
  "uPicked",
  "uFlare",
  "uFlareTint",
  "uMeal",
  "uMealAs",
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

/** The textures, in the order of their units. */
const UNITS = ["bg", "paths", "sky", "gas", "things"] as const;
const SAMPLERS = ["uBg", "uPaths", "uSky", "uGas", "uThings"] as const;

function withTexture(base: FullscreenGl | null): GlState | null {
  if (!base) return null;
  const { gl } = base;
  const textures = {} as Textures;
  for (const [unit, name] of UNITS.entries()) {
    const texture = gl.createTexture();
    if (!texture) return null;
    textures[name] = texture;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // The tables are read texel by texel; the pictures smoothly.
    const table = name === "paths" || name === "sky";
    const filter = table ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(base.uniforms[SAMPLERS[unit]!]!, unit);
    if (table) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      const [width, height] =
        name === "paths" ? [PATHS_W, PATHS_H] : [SKY_W, 1];
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        buildBend()[name],
      );
    } else {
      // Nothing there yet: see-through black.
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(4),
      );
    }
  }
  return { ...base, textures };
}

function upload(
  { gl, textures }: GlState,
  name: "bg" | "gas" | "things",
  source: TexImageSource,
) {
  gl.activeTexture(gl.TEXTURE0 + UNITS.indexOf(name));
  gl.bindTexture(gl.TEXTURE_2D, textures[name]);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, name !== "gas");
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, name === "things");
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

export const uploadBackdrop = (state: GlState, source: HTMLCanvasElement) =>
  upload(state, "bg", source);

/** The painted disk, and the objects that fall in (scripts/paint-hole.py). */
export function uploadPaint(
  state: GlState,
  name: "gas" | "things",
  source: TexImageSource,
) {
  const { gl } = state;
  upload(state, name, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  // The disk goes all the way round.
  if (name === "gas")
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
}

export type Rgb = readonly [number, number, number];
/** The hole that ate the art: whose strands are lit up, and what is on its
 *  way in. */
export type Feasting = {
  /** The two colours of the print being pointed at, unit length. */
  pick: readonly [Rgb, Rgb];
  /** 0 to 1. */
  picked: number;
  /** Two meals, four numbers each: x, y, size (in M, on the sky), alpha. */
  meals: Float32Array;
  /** Two meals, four numbers each: which, cos and sin of its turn, spare. */
  mealsAs: Float32Array;
  /** The colour the last one left. */
  flareTint: Rgb;
};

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
    /** Burning in the prints' own colours; without it, in `colours`. */
    ate?: Feasting | null;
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
  const { ate } = frame;
  gl.uniform1f(uniforms.uAte, ate ? 1 : 0);
  gl.uniform3fv(uniforms.uFlareTint, ate ? ate.flareTint : frame.colours.hot);
  if (ate) {
    gl.uniform3fv(uniforms.uPickA, ate.pick[0]);
    gl.uniform3fv(uniforms.uPickB, ate.pick[1]);
    gl.uniform1f(uniforms.uPicked, ate.picked);
    gl.uniform4fv(uniforms.uMeal, ate.meals);
    gl.uniform4fv(uniforms.uMealAs, ate.mealsAs);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeGl(state: GlState | null) {
  disposeFullscreenGl(state, (gl) => {
    for (const name of UNITS) gl.deleteTexture(state!.textures[name]);
  });
}
/** Which graphics chip draws the hero, on machines with two. */
export const HERO_POWER: WebGLPowerPreference = "low-power";
