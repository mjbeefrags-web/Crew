/**
 * The voyage: the CREW black hole seen from a camera that flies around it.
 *
 * The same Schwarzschild ray tracer as webgl.ts (geometric units, G = c =
 * M = 1; null geodesics from u'' + u = 3Mu², integrated as
 * a = -3 M h² x / r⁵ with velocity Verlet), but from a pinhole camera at a
 * finite position instead of a distant observer, so the lensing is right
 * from any viewpoint: above the disk, below it, beside the photon sphere.
 *
 * - The camera hovers (a static observer) at each point of the flight. A
 *   ray it sees at angle ψ from the outward radial has impact parameter
 *   b = r·sinψ/√(1 − 2M/r): the launch keeps the radial part of the view
 *   direction and stretches the sideways part by 1/√(1 − 2M/r), which
 *   makes |x × v| = b and the speed at infinity 1 (geodesic.ts derives it
 *   and geodesic.test.ts checks it: at 3M the shadow fills half the sky).
 * - The disk is a thin Novikov–Thorne disk in the plane z = 0, from the
 *   innermost stable circular orbit (6M), turning about +z at the
 *   Keplerian rate Ω = √(M/r³), with the Page–Thorne flux profile.
 * - Light from it is shifted by g = √(1 − 3M/r) / (1 − Ωλ) on its way out
 *   (λ = L_z/E of the photon), and by 1/√(1 − 2M/r_cam) on the way down to
 *   the hovering camera: the closer it is, the bluer and brighter ahead.
 *   Observed intensity goes as g⁴ and colour temperature as g·T(r).
 * - The photon ring is where rays skim the photon sphere (closest approach
 *   near 3M); the sky (stars and a nebula) is looked up in each escaping
 *   ray's final direction, so it stretches and rings as the camera moves.
 */

import {
  createFullscreenGlAsync,
  disposeFullscreenGl,
  type FullscreenGl,
} from "./fullscreenGl";
import { FLARE_GLSL, type Flare } from "./flare";
import { SKY_GLSL, STARS_EXTENSION } from "./stars";
const FRAGMENT_BODY = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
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
// The words on the sky behind the hole (skyWords.ts): two rows of the
// texture crossfading, on a thin ring of sky centred on the hole.
uniform sampler2D uWords;
uniform float uWordA;
uniform float uWordB;
uniform float uWordMix;
uniform float uWordAlpha;
uniform vec3 uWordTint;
uniform float uWordTheta;
uniform float uWordWidth;
uniform float uWordRows;
uniform float uWordMirror;
// Building toward a stop (0..1) and the flash when a piece breaks out.
uniform float uTension;
uniform float uFlash;
uniform float uPx;       // buffer pixels per CSS pixel
// How far the camera turned while the shutter was open (trail.ts).
uniform vec3 uOrbit;
uniform vec3 uAim;
// The camera's own motion. uVel: its velocity through space as a hovering
// observer would measure it (units of c): light from ahead crowds toward
// the way it goes and turns blue, from behind spreads and reddens. uRain:
// when not 0, the camera falls freely from rest far away (speed √(2M/r)),
// the one frame that carries on through the horizon; then it is that speed.
uniform vec3 uVel;
uniform float uRain;

const float HORIZON = 2.0;
const float R_IN = 6.0;
const float R_OUT = 16.0;
// Page–Thorne flux: its peak radius and the factor that makes the peak 1.
const float PT_NORM = 8726.81;
const float TIME_SCALE = 15.0;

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
${SKY_GLSL}
// The stars in direction d. jx and jy are how far d turns from one CSS pixel
// to the next, right and up, lens included: see stars.ts. slide is how far,
// in CSS pixels, the view alone slid under the shutter here (uAim).
vec3 starsAt(vec3 d, vec3 jx, vec3 jy, vec2 slide) {
  float a = dot(jx, jx);
  float b = dot(jx, jy);
  float c = dot(jy, jy);
  float det = max(a * c - b * b, 1e-14);
  // Sky per pixel without a lens, over what it is here: the magnification.
  float plain = uTanHalf * uPx / uUnit;
  // On the Einstein ring itself the sky turns inside out between one pixel
  // and the next and its slope says nothing: no star is drawn in that hairline.
  float raw = plain * plain / sqrt(det);
  float gain = min(raw, 3.2) * (1.0 - smoothstep(4.0, 9.0, raw));
  // Nor for a star dead behind the hole, which would draw out into a ring.
  float beta = length(d + normalize(uCam)) / plain;
  gain *= smoothstep(14.0, 44.0, beta);
  if (gain < 0.03) return vec3(0.0);

  // How a star's image moved here while the shutter was open. The lens is
  // carried round with the camera, so an orbit drags the sky through it: the
  // trail goes wherever the lens sends the light, curving round the hole.
  vec3 turned = cross(uOrbit, d);
  float p = dot(turned, jx);
  float q = dot(turned, jy);
  vec2 moved = slide - vec2(c * p - b * q, a * q - b * p) / det;

  return starField(d, jx, jy, vec4(a, b, c, det), moved, gain, plain, uTime);
}

// Lettering on a ring of sky around the direction straight behind the hole
// (as the camera sees it). Called with an escaped ray's final direction, so
// whatever reaches the eye is bent exactly like the stars around it.
vec3 words(vec3 d) {
  vec3 behind = normalize(-uCam);
  float theta = acos(clamp(dot(d, behind), -1.0, 1.0));
  float v = (theta - uWordTheta) / uWordWidth + 0.5;
  if (v <= 0.0 || v >= 1.0) return vec3(0.0);
  vec3 e1 = normalize(uUp - dot(uUp, behind) * behind);
  vec3 e2 = cross(behind, e1);
  float phi = atan(dot(d, e2), dot(d, e1));
  float u = phi / 6.2831853 + 0.5;
  // The copy that reaches the eye between the shadow and the Einstein ring
  // is the sky point-reflected through the hole: turned half round, and
  // inside out. The sky is written inside out so that copy reads upright.
  if (uWordMirror > 0.5) v = 1.0 - v;
  float rowH = 1.0 / uWordRows;
  float a = texture2D(uWords, vec2(u, (uWordA + 1.0 - v) * rowH)).r;
  float b = texture2D(uWords, vec2(u, (uWordB + 1.0 - v) * rowH)).r;
  return uWordTint * mix(a, b, uWordMix) * uWordAlpha * 1.7;
}

// Page–Thorne flux, peak 1 at r ≈ 9.55M, zero at the ISCO; the Newtonian
// (1 − √(6/r))/r³ far out. Same formula as pageThorneFlux in geodesic.ts.
float flux(float r) {
  if (r <= R_IN) return 0.0;
  const float S3 = 1.7320508;
  const float X0 = 2.4494897;
  float x = sqrt(r);
  float L = x - X0 - 0.5 * S3 * log(((x - S3) * (X0 + S3)) / ((X0 - S3) * (x + S3)));
  return max(L / (pow(r, 2.5) * (r - 3.0)) * PT_NORM, 0.0);
}

vec3 ramp(float t) {
  vec3 ember = mix(vec3(0.55, 0.12, 0.3), uWarm, 0.45);
  vec3 c = mix(ember, uWarm, smoothstep(0.1, 0.5, t));
  c = mix(c, uHot, smoothstep(0.45, 0.9, t));
  // Only the very hottest gas goes white; the rest keeps the print's colour.
  c = mix(c, vec3(1.0, 0.98, 0.94), smoothstep(1.05, 1.9, t));
  return c;
}

// The gas, in the frame turning with it (angle a = φ − Ωt, Ω = r^-3/2).
// Large clumps, plus thin filaments drawn out along the orbits: noise on a
// cylinder (periodic in angle, stretched along it, fine across radius), so
// differential rotation shears them into long arcs as it would real gas.
float gasAt(float rh, float phi, float t) {
  float a = phi - pow(rh, -1.5) * t;
  vec2 orbit = vec2(cos(a), sin(a));
  float R = rh / 5.196152;
  float clumps = fbm(orbit * 2.6 + vec2(R * 2.9, R * 1.3));
  // Narrow lanes between rings of gas, wandering with the clumps.
  float lanes = 0.72 + 0.28 * sin(log(rh) * 26.0 + clumps * 5.0);
#ifdef CREW_LITE
  // Weak GPUs: the clumps and lanes only, no filament noise. Same look from
  // far, far fewer noise lookups per bit of gas.
  float arcs = 0.5 + 0.5 * sin(a * 6.0 + clumps * 4.0 + log(rh) * 18.0);
  return (0.24 + 1.1 * clumps) * (0.55 + 0.65 * arcs) * lanes;
#else
  vec3 c = vec3(orbit * 1.7, log(rh) * 10.0);
  float strands = 0.0;
  float w = 0.5;
  for (int i = 0; i < 3; i++) {
    strands += w * (1.0 - abs(2.0 * noise3(c) - 1.0));
    c = c * vec3(2.05, 2.05, 2.3) + vec3(5.2, 1.3, 7.7);
    w *= 0.5;
  }
  return (0.22 + 1.15 * clumps) * (0.35 + 1.1 * strands * strands) * lanes;
#endif
}
// Shear winds any pattern ever tighter; two copies half a period apart,
// crossfaded, keep it fresh forever.
float gas(float rh, float phi, float t) {
  const float PERIOD = 14.0 * TIME_SCALE;
  float t1 = mod(t, PERIOD);
  float t2 = mod(t + PERIOD * 0.5, PERIOD);
  float w = abs(t1 / PERIOD * 2.0 - 1.0);
  return mix(gasAt(rh, phi, t1), gasAt(rh, phi, t2), 1.0 - w);
}

${FLARE_GLSL}
// Light from far away arriving shifted by g (observed over emitted
// frequency): its colour temperature goes as g, so it turns blue-white and
// brightens ahead, red and dim behind. Held gentle: at g = 1 nothing changes.
vec3 shifted(vec3 c, float g) {
  float t = clamp(log2(max(g, 1e-3)), -2.5, 2.0);
  vec3 tint = t > 0.0
    ? mix(vec3(1.0), vec3(0.72, 0.86, 1.32), min(t, 1.0))
    : mix(vec3(1.0), vec3(1.3, 0.55, 0.32), min(-t, 1.0));
  return c * tint * min(g * g, 4.0);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy - uCenter) / uUnit;
  vec3 dir = normalize(uFwd + uTanHalf * (ndc.x * uRight + ndc.y * uUp));

  vec3 pos = uCam;
  float rCam = length(uCam);
  vec3 radial = uCam / rCam;
  vec3 vel;
  // Frequency seen over frequency at infinity, for light from far away.
  float gCam;
  // Light that could only have come from inside: dark.
  bool unseen = false;
  if (uRain > 0.0) {
    // Falling freely (launchFalling() in geodesic.ts). Seen at cosine μ from
    // the outward radial, the ray has impact parameter b = r·sinψ/(1 + βμ)
    // and its energy is scaled by 1/(1 + βμ). Traced back, it moves outward
    // when μ + β > 0: inside the horizon (β > 1), always.
    float mu = dot(dir, radial);
    vec3 side = dir - mu * radial;
    // Inside the horizon, looking down past μ = −1/β, the light would need
    // negative energy at infinity: it comes from the hole itself.
    unseen = 1.0 + uRain * mu < 0.02;
    float k = 1.0 / max(1.0 + uRain * mu, 0.02);
    float across = length(side) * k; // b / r
    float out_ = sqrt(max(1.0 - across * across * (1.0 - 2.0 / rCam), 0.0));
    vel = (mu + uRain >= 0.0 ? 1.0 : -1.0) * out_ * radial + side * k;
    gCam = k;
  } else {
    // A moving camera sees each direction where a hovering one would see it
    // closer to the way it moves (aberration); that is the ray traced.
    vec3 look = dir;
    float doppler = 1.0;
    float speed = length(uVel);
    if (speed > 1e-4) {
      vec3 n = uVel / speed;
      float c1 = dot(dir, n);
      float c0 = (c1 - speed) / (1.0 - speed * c1);
      vec3 perp = dir - c1 * n;
      float pl = length(perp);
      look = c0 * n + (pl > 1e-6 ? perp / pl : vec3(0.0)) * sqrt(max(1.0 - c0 * c0, 0.0));
      doppler = sqrt(1.0 - speed * speed) / (1.0 - speed * c1);
    }
    // The hovering camera's ray: radial part kept, sideways part stretched by
    // the lapse, so |x × v| is the impact parameter and the speed at
    // infinity is 1 (see the header, and launch() in geodesic.ts).
    float lapse = sqrt(max(1.0 - 2.0 / rCam, 0.02));
    float cosPsi = dot(look, radial);
    vel = cosPsi * radial + (look - cosPsi * radial) / lapse;
    // Blueshift on the way down to the hovering camera, times the Doppler.
    gCam = doppler / sqrt(max(1.0 - 2.0 / rCam, 0.06));
  }
  vec3 hv = cross(pos, vel);
  float h2 = dot(hv, hv);
  float b = sqrt(h2);
  // A pixel's worth of impact parameter, for the photon ring's width.
#ifdef GL_OES_standard_derivatives
  float bPixel = length(vec2(dFdx(b), dFdy(b)));
#else
  // Old GPU without derivatives: approximate from the field of view.
  float bPixel = max(0.001, b * uTanHalf * uPx / uUnit);
#endif
  // Photon L_z / E about the disk's axis (+z); it travels against the trace.
  float lambda = -hv.z;
  // Light's gain held under ~4x: past that the picture is all white (an
  // exposure limit, not physics).
  float gLight = min(gCam, 4.0);
  float escape = max(rCam + 6.0, 60.0);

  vec3 light = vec3(0.0);
  float through = 1.0;
  bool captured = false;
  float rMin = 1e4;
  // How close the ray came to the photon sphere (r = 3M): the photon ring is
  // only where rays wind there, not wherever the impact parameter is √27.
  float near3 = 1e4;
  if (unseen) captured = true;
  float t = uTime * TIME_SCALE;

#ifdef CREW_LITE
  for (int i = 0; i < 170; i++) {
#else
  for (int i = 0; i < 300; i++) {
#endif
    if (captured) break;
    float r = length(pos);
    rMin = min(rMin, r);
    near3 = min(near3, abs(r - 3.0));
    // Into the horizon going inward (traced back: it came from there). A ray
    // from a camera already inside starts out through it, going outward.
    if (r < HORIZON && dot(pos, vel) < 0.0) { captured = true; break; }
    if (r > escape && dot(pos, vel) > 0.0) break;
    // Step in path length: near a close camera rays start faster than 1.
    float dt = clamp(0.05 * uStepScale * (r - 1.6), 0.012, 3.0) / max(length(vel), 1.0);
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
        float g = sqrt(1.0 - 3.0 / rh) / (1.0 - omega * lambda) * gLight;
        float F = flux(rh);
        float phi = atan(hit.y, hit.x);
        float density = gas(rh, phi, t) + flareAt(rh, phi, omega, TIME_SCALE);
        float g2 = g * g;
        // Observed intensity ∝ g⁴ × emitted; colour temperature ∝ g·T(r).
        float level = pow(F * g2 * g2 * density, 0.7);
        float temperature = g * pow(F, 0.25) * (0.88 + 0.22 * density);
        // Thin where the gas is thin: the lensed far side shows through.
        float alpha = body * clamp(density * 0.75, 0.0, 0.92);
        light += through * ramp(temperature) * level * 2.6 * body;
        through *= 1.0 - alpha;
        if (through < 0.02) break;
      }
    }
    pos = next;
  }

  // Where the ray ends up, and how that changes per CSS pixel (taken here,
  // where every pixel runs the same code, as derivatives must be).
  vec3 away = normalize(vel);
#ifdef GL_OES_standard_derivatives
  vec3 jx = dFdx(away) * uPx;
  vec3 jy = dFdy(away) * uPx;
#else
  // No derivatives (old GPU): look the stars up at the plain pixel angle.
  float plainStep = uTanHalf * uPx / uUnit;
  vec3 jx = uRight * plainStep;
  vec3 jy = uUp * plainStep;
#endif
  // Turning the view slides the whole picture, lens and all.
  vec3 seen = uFwd + uTanHalf * (ndc.x * uRight + ndc.y * uUp);
  vec3 swept = cross(uAim, seen);
  vec2 slide = (uTanHalf * ndc * dot(swept, uFwd) - vec2(dot(swept, uRight), dot(swept, uUp)))
    * uUnit / (uTanHalf * uPx);
  vec3 base = captured ? vec3(0.0) : shifted(sky(away) + starsAt(away, jx, jy, slide), gCam);
  // Only the copy formed by rays that passed inside the Einstein radius
  // (impact parameter below √(4M·d)): the readable ring hugging the shadow.
  // The outer copy would land as huge letter fragments at the screen's edge.
  if (!captured && uWordAlpha > 0.001) {
    float inner = 1.0 - smoothstep(0.92, 1.04, sqrt(h2) / sqrt(4.0 * rCam));
    if (inner > 0.0) base += words(normalize(vel)) * inner;
  }
  // The photon ring, at the shadow's edge: rays with impact parameter just
  // above 3√3 M wind round the photon sphere before escaping, piling up the
  // disk's higher-order images (n ≥ 2, each ~e^-π as wide as the last) into
  // a line far thinner than a pixel. Drawn one to two pixels wide whatever
  // the resolution (w is a pixel's worth of impact parameter), with a soft
  // glow outside it; the same line, faded, anti-aliases the shadow's edge.
  float w = max(0.003, 1.4 * bPixel);
  float edge = abs(b - 5.196152);
  vec3 ringColour = mix(uHot, vec3(1.0, 0.96, 0.88), 0.55);
  float skim = 1.0 - smoothstep(0.12, 0.45, near3);
  float ring = captured
    ? 0.55 * max(0.0, 1.0 - edge / w) * skim
    : exp(-edge / w * 1.4) * skim + 0.25 * exp(-edge / 0.45);
  light += through * ringColour * ring * 0.85 * gLight * (1.0 + 1.8 * uFlash);
  light *= 1.0 + 0.3 * uFlash;
  // Tone map the brightness, not each channel, so bright gas keeps its
  // colour; only what is still past white rolls toward it.
  float lum = dot(light, vec3(0.2126, 0.7152, 0.0722));
  float mapped = 1.0 - exp(-lum * 1.8);
  light *= mapped / max(lum, 1e-4);
  float peak = max(max(light.r, light.g), light.b);
  light = mix(light / max(peak, 1.0), vec3(mapped), smoothstep(1.0, 2.2, peak) * 0.6);
  vec3 colour = base * through + light;
  // A soft vignette, and the fall to black past the horizon.
  // Tension closes the edges in before a stop; the flash opens them again.
  float vignette = 1.0 - (0.35 + 0.55 * uTension) * dot(ndc * 0.6, ndc * 0.6);
  colour *= vignette * (1.0 - uFade);
  gl_FragColor = vec4(min(colour, vec3(1.0)), 1.0);
}
`;

export type VoyageGl = FullscreenGl & {
  words: WebGLTexture | null;
};

const UNIFORMS = [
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
  "uWords",
  "uWordA",
  "uWordB",
  "uWordMix",
  "uWordAlpha",
  "uWordTint",
  "uWordTheta",
  "uWordWidth",
  "uWordRows",
  "uWordMirror",
  "uTension",
  "uFlash",
  "uPx",
  "uOrbit",
  "uAim",
  "uVel",
  "uRain",
  "uFlare",
];

function ready(base: FullscreenGl | null): VoyageGl | null {
  if (!base) return null;
  base.gl.uniform1i(base.uniforms.uWords, 0);
  return { ...base, words: null };
}

/** The shader for this device: old GPUs that lack fragment highp get
 *  mediump, and weak ones (old Android phones, older laptops) get the light
 *  variant: shorter rays, no gas filaments and no star trails. */
function fragmentSource(lite: boolean) {
  return `${STARS_EXTENSION}${lite ? "#define CREW_LITE 1\n" : ""}${FRAGMENT_BODY}`;
}

/** The same, compiled in the background (see createFullscreenGlAsync): the
 *  flight starts this while the visitor is still at the hero. */
export async function createVoyageGlAsync(
  canvas: HTMLCanvasElement,
  options: { lite?: boolean } = {},
): Promise<VoyageGl | null> {
  return ready(
    await createFullscreenGlAsync(
      canvas,
      fragmentSource(Boolean(options.lite)),
      UNIFORMS,
      "high-performance",
    ),
  );
}

/** Hand the painted words (skyWords.ts) to the GPU; mipmapped, so the
 *  lettering stays clean where the lens squeezes it small. */
export function setSkyWords(state: VoyageGl, source: HTMLCanvasElement) {
  const { gl } = state;
  if (gl.isContextLost()) return;
  const texture = state.words ?? gl.createTexture();
  if (!texture) return;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    source,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  state.words = texture;
}

/** What the sky says this frame. */
export type SkyWords = {
  /** Texture rows to crossfade between, and how far from a to b. */
  a: number;
  b: number;
  mix: number;
  alpha: number;
  tint: Vec3;
  rows: number;
};

export type Vec3 = readonly [number, number, number];

const STILL: Vec3 = [0, 0, 0];
const NO_FLARE: Flare = [0, 8, 0, 0];

export function drawVoyage(
  state: VoyageGl,
  frame: {
    width: number;
    height: number;
    /** Buffer pixels per CSS pixel: stars keep their size on any screen. */
    pixel?: number;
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
      distance: number;
    };
    time: number;
    fade: number;
    hot: Vec3;
    warm: Vec3;
    words?: SkyWords;
    tension?: number;
    flash?: number;
    /** A knot of hot gas going round (flare.ts). */
    flare?: Flare;
    /** The camera's turn under the shutter (trail.ts): the stars trail. */
    turn?: { orbit: Vec3; aim: Vec3 };
    /** The camera's own motion (motionAt). */
    motion?: Motion;
  },
) {
  const { gl, uniforms: u } = state;
  const { camera } = frame;
  gl.viewport(0, 0, frame.width, frame.height);
  gl.uniform2f(u.uRes, frame.width, frame.height);
  gl.uniform1f(u.uUnit, frame.unit);
  gl.uniform1f(u.uPx, frame.pixel ?? 1);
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
  const words = state.words ? frame.words : undefined;
  gl.uniform1f(u.uWordAlpha, words?.alpha ?? 0);
  if (words) {
    // A ring of sky placed against the Einstein angle at the camera's
    // distance (θE ≈ √(4M/d)), so the lensed lettering keeps the same place
    // on screen from far out to the edge of the shadow.
    const einstein = Math.sqrt(4 / Math.max(2.5, camera.distance));
    gl.uniform1f(u.uWordTheta, einstein * SKY_RING.at);
    gl.uniform1f(u.uWordWidth, einstein * SKY_RING.width);
    gl.uniform1f(u.uWordMirror, SKY_RING.mirror ? 1 : 0);
    gl.uniform1f(u.uWordA, words.a);
    gl.uniform1f(u.uWordB, words.b);
    gl.uniform1f(u.uWordMix, words.mix);
    gl.uniform3fv(u.uWordTint, words.tint);
    gl.uniform1f(u.uWordRows, words.rows);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.words);
  }
  gl.uniform1f(u.uTension, frame.tension ?? 0);
  gl.uniform1f(u.uFlash, frame.flash ?? 0);
  gl.uniform4fv(u.uFlare, frame.flare ?? NO_FLARE);
  gl.uniform3fv(u.uOrbit, frame.turn?.orbit ?? STILL);
  gl.uniform3fv(u.uAim, frame.turn?.aim ?? STILL);
  gl.uniform3fv(u.uVel, frame.motion?.velocity ?? STILL);
  gl.uniform1f(u.uRain, frame.motion?.rain ?? 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Where the lettered ring sits behind the hole, in Einstein angles. */
export const SKY_RING = { at: 1.05, width: 0.5, mirror: true };

export function disposeVoyageGl(state: VoyageGl | null) {
  disposeFullscreenGl(state, (gl) => {
    if (state?.words) gl.deleteTexture(state.words);
  });
}

/* ------------------------------------------------------------------ */
/* The flight path                                                     */
/* ------------------------------------------------------------------ */

/** One key on the path: distance (M), inclination from the disk's +z axis
 *  (degrees, signed: past 0 the camera has gone over the north pole, past
 *  ±180 under the south pole), azimuth (degrees), vertical field of view
 *  (degrees), how far to turn aside from the hole, and how the camera gets
 *  here from the key before: a dash, a hop, a slow hold, a dive through the
 *  dark to the far side, or the fall. A dash flies past the hole: one clean
 *  arc round it, eyes ahead on the way it is going, so the hole slides
 *  across the view, looms as the camera passes, and is turned back to on
 *  landing. (Pinned to the middle instead, the hole looks like it is the
 *  one turning.) */
type Move = "dash" | "hop" | "hold" | "through" | "fall";
type Stop = {
  at: number;
  distance: number;
  inclination: number;
  azimuth: number;
  fov: number;
  look: number;
  move: Move;
};

const key = (
  at: number,
  distance: number,
  inclination: number,
  azimuth: number,
  fov: number,
  look = 0,
  move: Move = "hold",
): Stop => ({ at, distance, inclination, azimuth, fov, look, move });

// Five viewpoints, one per piece (Voyage.tsx CAPTIONS), corner to corner.
// The first two moves carry the camera left and down across the screen, the
// last two right and up, so the flight turns back on itself round the dive
// in its middle. The disk looks the same from every side, so going round it
// level shows nothing: every move also crosses its plane, and it visibly
// tips. Between the second and third pieces the camera doesn't go round:
// it dives straight down to the edge of the horizon, where the dark fills
// almost the whole sky, swings to the far side down there, and climbs out
// the opposite way, still looking back at it. After the fifth, the fall
// through the horizon. Screen right at the start is +y.
export const FLIGHT: readonly Stop[] = [
  key(0.0, 70, 82, -105, 30), // as the hero sees it
  // 1 · Dived away down and to the left, through the disk's plane: it
  //     closes to a line and opens again from underneath.
  key(0.08, 42, 143, 107.2, 38, 0, "dash"),
  key(0.142, 39, 136.8, 99.4, 38),
  // 2 · Off to the left, back up through the plane, high over the disk.
  key(0.214, 33, 27.5, 115.8, 44, 0, "dash"),
  key(0.29, 31, 17, 121.5, 44),
  // 3 · Through the dark: in at the horizon's edge, out the far side,
  //     under the disk, looking back at it.
  key(0.4, 28, 164, 300.6, 48, 0, "through"),
  key(0.484, 26, 163, 310.6, 48),
  // 4 · Slid round to the opposite side again, edge on.
  key(0.568, 20, 92, 490.6, 54, 4, "hop"),
  key(0.664, 18, 90, 500.6, 56, 8),
  // 5 · On round to the next corner, close, below the disk.
  key(0.746, 12, 122, 590.6, 64, 10, "hop"),
  key(0.836, 10.5, 124, 600.6, 66, 14),
  // The horizon: swing round to face it, then fall straight in, through it
  // (at r = 2M, about 0.924) and on, until the dark closes (FALL_END).
  key(0.88, 4.6, 110, 630.6, 84, 40, "hop"),
  key(1.0, 0.9, 94, 660.6, 70, 0, "fall"),
];

/** Each piece's hold: from landing at its viewpoint to leaving it. */
export const HOLDS: readonly (readonly [number, number])[] = FLIGHT.flatMap(
  (stop, i) =>
    stop.move !== "hold" && FLIGHT[i + 1]?.move === "hold"
      ? [[stop.at, FLIGHT[i + 1]!.at] as const]
      : [],
);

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

const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** How far through a move the camera is, for time t through it. */
function eased(move: Move, t: number) {
  if (move === "fall") return t * t * (2 - t); // gathers pace, never stops
  if (move === "hop") return smootherstep(t); // off the mark, swoop, settle
  return t * t * (3 - 2 * t);
}
/** A hop lifts the camera away from the hole and widens the lens, most at
 *  its middle: the jump between viewpoints. */
const HOP_LIFT = 0.4;
const HOP_FOV = 10;
/** A dash passes closer by this much at its middle, and looks this far ahead
 *  of the hole (in half screen heights): the hole looms and slides aside. */
const DASH_DIP = 0.24;
const DASH_LEAD = 0.62;
/** How deep a dive goes: just outside the horizon (2 M), where the shadow
 *  fills nearly the whole sky and the light of everything else is squeezed
 *  into a bright rim. */
const DIVE_DEPTH = 2.25;
/** The fall is over by this fraction of its move (0.955 of the flight, where
 *  the screen opens onto the way out); after it the camera stays put. */
const FALL_END = 0.625;
/** The lens opens this much (degrees) at the bottom of the dive, so the
 *  ring of crushed, blue-shifted sky held round the dark stays in frame. */
const DIVE_FOV = 30;
/** At the bottom of the dive the shadow fills everything round the hole;
 *  the eyes turn this far (degrees) along the way the camera skims, where
 *  the whole sky has crowded into one blue-white disc, and back to the hole
 *  before the next piece comes out of it. */
const DIVE_LOOK = 90;

/** A turn of the view away from the path, from a drag or the idle drift
 *  (degrees): the camera orbits the hole about its own up (yaw) and right
 *  (pitch) axes, so the hole stays put and the world swings past. */
export type Steer = { yaw: number; pitch: number };

/** Unit direction from the hole at an inclination and azimuth (degrees). */
function towards(inclination: number, azimuth: number): Vec3 {
  const si = Math.sin(inclination * DEG);
  return [
    si * Math.cos(azimuth * DEG),
    si * Math.sin(azimuth * DEG),
    Math.cos(inclination * DEG),
  ];
}
/** Along the straightest way round (a great circle) from a to b. Seen from
 *  the camera, the whole world then turns about one steady axis. */
function arcBetween(a: Vec3, b: Vec3, t: number): Vec3 {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot3(a, b))));
  return normalise(
    add3(scale3(a, Math.sin((1 - t) * angle)), scale3(b, Math.sin(t * angle))),
  );
}

/** Position on the path (no camera frame yet). */
function pathAt(p: number) {
  let index = 0;
  while (index < FLIGHT.length - 2 && p > FLIGHT[index + 1]!.at) index += 1;
  const a = FLIGHT[index]!;
  const b = FLIGHT[index + 1]!;
  const raw = Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at)));
  const t = b.move === "fall" ? Math.min(1, raw / FALL_END) : raw;
  const through = b.move === "through";
  // A dive turns round the hole mostly down low, in the dark, and spreads
  // the turn over the whole move so the view never whips.
  const e = through
    ? (() => {
        const x = Math.min(1, Math.max(0, (t - 0.06) / 0.88));
        return x * x * (3 - 2 * x);
      })()
    : eased(b.move, t);
  const arc = b.move === "hop" ? Math.sin(Math.PI * t) : 0;
  const pass = b.move === "dash" ? Math.sin(Math.PI * e) ** 2 : 0;
  // Distance on a log scale: the dive feels even, not sudden at the end.
  const distance = through
    ? Math.exp(
        t < 0.5
          ? lerp(
              Math.log(a.distance),
              Math.log(DIVE_DEPTH),
              smootherstep(t / 0.5),
            )
          : lerp(
              Math.log(DIVE_DEPTH),
              Math.log(b.distance),
              smootherstep((t - 0.5) / 0.5),
            ),
      )
    : Math.exp(lerp(Math.log(a.distance), Math.log(b.distance), e)) *
      (1 + HOP_LIFT * arc) *
      (1 - DASH_DIP * pass);
  const position = scale3(
    b.move === "dash"
      ? arcBetween(
          towards(a.inclination, a.azimuth),
          towards(b.inclination, b.azimuth),
          e,
        )
      : towards(
          lerp(a.inclination, b.inclination, e),
          lerp(a.azimuth, b.azimuth, e),
        ),
    distance,
  );
  const deep = through ? Math.sin(Math.PI * t) ** 2 : 0;
  const fov = (lerp(a.fov, b.fov, e) + HOP_FOV * arc + DIVE_FOV * deep) * DEG;
  return {
    position,
    distance,
    fov,
    // How far ahead of the hole the camera looks, along the way it flies.
    lead: through
      ? DIVE_LOOK *
        DEG *
        Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.05) / 0.8))) ** 2
      : Math.atan(DASH_LEAD * pass * Math.tan(fov / 2)),
    // Close in, the shadow fills half the sky: turn aside to keep the bent
    // light at the edge of the dark in view.
    look: lerp(a.look, b.look, e) * DEG,
  };
}

/**
 * The camera's up along the path, carried without turning (parallel
 * transport): each step keeps as much of the last up as stays square to the
 * new line of sight. So the view never rolls by itself: moving over a pole,
 * the hole doesn't spin, the disk and the sky swing past as they would for
 * someone flying that path. Starts level with the disk, as the hero sees it.
 */
const TRANSPORT_STEPS = 4096;
const UPS: Vec3[] = (() => {
  const ups: Vec3[] = [];
  let up: Vec3 = [0, 0, 1];
  for (let i = 0; i <= TRANSPORT_STEPS; i += 1) {
    const toHole = normalise(scale3(pathAt(i / TRANSPORT_STEPS).position, -1));
    up = normalise(sub3(up, scale3(toHole, dot3(up, toHole))));
    ups.push(up);
  }
  return ups;
})();

function dot3(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function scale3(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
/** Rotate v about the unit axis k by angle (Rodrigues). */
function rotate(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add3(
    add3(scale3(v, c), scale3(cross(k, v), s)),
    scale3(k, dot3(k, v) * (1 - c)),
  );
}

/** Where the camera is at a point along the flight (0..1), looking at the hole. */
export function cameraAt(progress: number, steer?: Steer) {
  const p = Math.min(1, Math.max(0, progress));
  const path = pathAt(p);
  let position = path.position;
  const { distance } = path;
  let toHole = normalise(scale3(position, -1));
  // The carried up, read between table entries and squared to the view.
  const at = p * TRANSPORT_STEPS;
  const i = Math.min(TRANSPORT_STEPS - 1, Math.floor(at));
  const f = at - i;
  const carried = add3(scale3(UPS[i]!, 1 - f), scale3(UPS[i + 1]!, f));
  let flatUp = normalise(sub3(carried, scale3(toHole, dot3(carried, toHole))));
  let flatRight = normalise(cross(toHole, flatUp));
  // A drag or the drift: orbit the hole about the camera's own axes.
  if (steer && (steer.yaw !== 0 || steer.pitch !== 0)) {
    const yaw = -steer.yaw * DEG;
    const pitch = steer.pitch * DEG;
    position = rotate(position, flatUp, yaw);
    flatRight = rotate(flatRight, flatUp, yaw);
    position = rotate(position, flatRight, pitch);
    flatUp = rotate(flatUp, flatRight, pitch);
    toHole = normalise(scale3(position, -1));
  }
  // On a dash, look ahead along the way the camera is flying.
  let ahead = toHole;
  if (path.lead > 1e-5) {
    const step = 1e-4;
    const way = sub3(
      scale3(pathAt(p + step).position, 1 / pathAt(p + step).distance),
      scale3(pathAt(p - step).position, 1 / pathAt(p - step).distance),
    );
    const axis = normalise(cross(toHole, way));
    ahead = rotate(toHole, axis, path.lead);
    flatUp = rotate(flatUp, axis, path.lead);
    flatRight = rotate(flatRight, axis, path.lead);
  }
  // Turn aside (a yaw of the view in its own frame).
  const forward = normalise(
    add3(
      scale3(ahead, Math.cos(path.look)),
      scale3(flatRight, Math.sin(path.look)),
    ),
  );
  // No banking: the picture never rolls, only the camera moves.
  const right = normalise(cross(forward, flatUp));
  const up = flatUp;
  const tanHalf = Math.tan(path.fov / 2);
  // Where the hole's centre lands on screen, in units of half the screen's
  // height from its centre (+x right, +y up), held to just past the edges.
  const depth = Math.max(0.05, dot3(toHole, forward));
  const hole: readonly [number, number] = [
    Math.max(-2.2, Math.min(2.2, dot3(toHole, right) / depth / tanHalf)),
    Math.max(-1.2, Math.min(1.2, dot3(toHole, up) / depth / tanHalf)),
  ];
  return { position, right, up, forward, tanHalf, distance, hole };
}

export type Camera = ReturnType<typeof cameraAt>;

/** The camera's own motion: a velocity (fraction of c, as a hovering
 *  observer measures it) or, falling freely, its speed √(2M/r). */
export type Motion = { velocity: Vec3; rain: number };
const AT_REST: Motion = { velocity: [0, 0, 0], rain: 0 };

/**
 * How fast the camera itself is moving, which changes what it sees
 * (aberration and Doppler; the path is not changed by it). Only the two
 * trips to the horizon move fast enough to matter:
 *
 * - The dive through the dark goes at up to the local escape speed √(2M/r),
 *   along its path, slowing to rest at the viewpoints at either end. Falling
 *   in, the sky crowds forward into a blue ring held round the dark instead
 *   of being swallowed; swinging round at the bottom it piles up the way
 *   the camera goes.
 * - The fall picks up the free-fall speed over its first third, then is a
 *   free fall from rest far away: through the horizon the shadow ahead stays
 *   about 42° across, the sky behind reddens to half its frequency, and
 *   nothing marks the line at all.
 */
export function motionAt(progress: number, steer?: Steer): Motion {
  const p = Math.min(1, Math.max(0, progress));
  let index = 0;
  while (index < FLIGHT.length - 2 && p > FLIGHT[index + 1]!.at) index += 1;
  const a = FLIGHT[index]!;
  const b = FLIGHT[index + 1]!;
  if (b.move !== "through" && b.move !== "fall") return AT_REST;
  const raw = Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at)));
  const here = cameraAt(p, steer);
  const r = here.distance;
  const free = Math.sqrt(2 / r);
  if (b.move === "fall") {
    const t = Math.min(1, raw / FALL_END);
    const ramp = Math.min(1, t / 0.3);
    const pick = ramp * ramp * (3 - 2 * ramp);
    if (pick >= 1 || r < 2.05) return { velocity: [0, 0, 0], rain: free };
    const inward = scale3(here.position, (-pick * free) / r);
    return { velocity: inward, rain: 0 };
  }
  const step = 1e-4;
  const way = sub3(
    cameraAt(Math.min(1, p + step), steer).position,
    cameraAt(Math.max(0, p - step), steer).position,
  );
  const length = Math.hypot(way[0], way[1], way[2]);
  if (length < 1e-9) return AT_REST;
  const speed = Math.min(0.94, free) * Math.sin(Math.PI * raw) ** 2;
  return { velocity: scale3(way, speed / length), rain: 0 };
}

/** The same camera looking along another direction (the view trailing its
 *  path, Voyage.tsx), its up kept as near the camera's own as it can be. */
export function aim(camera: Camera, forward: Vec3): Camera {
  const f = normalise(forward);
  const right = normalise(cross(f, camera.up));
  const up = cross(right, f);
  const toHole = normalise(scale3(camera.position, -1));
  const depth = Math.max(0.05, dot3(toHole, f));
  const hole: readonly [number, number] = [
    Math.max(-2.2, Math.min(2.2, dot3(toHole, right) / depth / camera.tanHalf)),
    Math.max(-1.2, Math.min(1.2, dot3(toHole, up) / depth / camera.tanHalf)),
  ];
  return { ...camera, forward: f, right, up, hole };
}
