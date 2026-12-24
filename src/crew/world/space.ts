import type { WorldId } from "./scene";

/**
 * The space beyond each print, as fragment shaders. Every one is that print's
 * own ground carried on into depth, in its own flat inks: the ripple and the
 * checkerboard behind the hourglass, the spiral, the rainbow rings over the
 * zebra floor, the grooves of the record, the bright clouds of colour behind
 * the doors. At the far end of all five: the CREW black hole, which bends
 * whatever is behind it and wears a disk of that world's own colours.
 */

/**
 * The edge of the opening burnt through the print: not a perfect circle, and
 * never still. The space and the cutouts both cut along it (uTime in both).
 */
export const BURN = `
float burn(float a) {
  return 1.0 + 0.05 * sin(a * 5.0 + uTime * 0.9) + 0.03 * sin(a * 11.0 - uTime * 1.4) + 0.015 * sin(a * 23.0 + uTime * 2.3);
}`;

/** Two inks from each print, for its hole's disk and the glow behind it. */
const INKS: Record<WorldId, readonly [string, string]> = {
  "mind-01": ["PINK", "ORANGE"],
  "mind-02": ["LIME", "TEAL"],
  "mind-03": ["PURPLE", "TEAL"],
  "mind-04": ["PINK", "TEAL"],
  "mind-05": ["PURPLE", "PINK"],
};

const SHARED = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 uCentre;   // the way in, in pixels
uniform float uUnit;    // pixels per print unit
uniform float uTravel;
uniform float uTime;
uniform float uOpen;    // radius of the opening in the print
uniform float uHole;    // radius of the hole at the end
uniform vec2 uMid;      // the middle of the print, in pixels
uniform vec3 uTap;      // last touch: where, in print units, and how long ago
uniform float uBeat;    // the Signal Sea's beat
uniform float uTear;    // how badly the picture tears, as a channel changes
uniform float uStop;    // 1 while time is held still
uniform float uRoll;    // how far the world has turned over
#define PI 3.14159265
const vec3 INK = vec3(0.055, 0.04, 0.07);
const vec3 CREAM = vec3(0.96, 0.925, 0.83);
const vec3 PINK = vec3(0.98, 0.21, 0.62);
const vec3 ORANGE = vec3(1.0, 0.45, 0.07);
const vec3 YELLOW = vec3(1.0, 0.77, 0.1);
const vec3 PURPLE = vec3(0.58, 0.26, 0.92);
const vec3 TEAL = vec3(0.13, 0.76, 0.75);
const vec3 LIME = vec3(0.62, 0.9, 0.3);

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Width of a pixel in x, where x may jump by whole turns at the seam.
float wide(float x, float x2) { return min(fwidth(x), fwidth(x2)); }

// One of five inks by index.
vec3 pick(float i, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e) {
  float n = mod(floor(i + 0.5), 5.0);
  return n < 0.5 ? a : n < 1.5 ? b : n < 2.5 ? c : n < 3.5 ? d : e;
}
// Five flat inks in stripes of x, edges softened to a pixel.
vec3 stripes(float x, float w, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e) {
  float i = floor(x);
  float f = x - i;
  float s = clamp(w, 1e-4, 1.0);
  vec3 here = pick(i, a, b, c, d, e);
  vec3 next = pick(i + 1.0, a, b, c, d, e);
  vec3 col = mix(here, next, smoothstep(1.0 - s, 1.0, f));
  // Too fine to draw: settle to the average rather than shimmer.
  return mix(col, (a + b + c + d + e) / 5.0, smoothstep(0.6, 1.6, w));
}
// A drawn line where x crosses a whole number, t pixels thick.
float line(float x, float w, float t) {
  float d = abs(fract(x - 0.5) - 0.5);
  return (1.0 - smoothstep(t * w - w * 0.6, t * w + w * 0.6, d)) * (1.0 - smoothstep(0.15, 0.4, w));
}
float tri(float x) { return abs(fract(x) * 2.0 - 1.0); }

// The ground plane: x across, y into the distance.
vec2 ground(vec2 p, float height) {
  float d = height / max(-p.y, 1e-3);
  return vec2(p.x * d, d + uTravel);
}
vec3 checks(vec2 g, vec3 a, vec3 b) {
  vec2 w = max(fwidth(g), 1e-4);
  vec2 s = clamp((abs(fract(g * 0.5) - 0.5) - 0.25) / w * 2.0, -0.5, 0.5);
  float c = 0.5 + 2.0 * s.x * s.y;
  return mix(mix(a, b, c), (a + b) * 0.5, smoothstep(0.35, 1.0, max(w.x, w.y)));
}
`;

const SPACES: Record<WorldId, string> = {
  // Orange and pink ripples to the horizon, over the checkerboard, with the
  // rainbow sand running down the middle of it.
  "mind-01": `
vec3 space(vec2 p, float r, float a, float a2) {
  float deep = 0.62 / r;
  float wob = 0.42 * sin(a * 8.0 + deep * 0.9 + uTime * 0.25) + 0.2 * sin(a * 14.0 - deep * 1.4);
  vec3 col = stripes(deep * 1.25 + wob + uTravel * 1.5, fwidth(deep * 1.25) * 1.3, PINK, ORANGE, PINK * vec3(1.0, 1.15, 0.8), YELLOW, ORANGE * vec3(1.0, 0.82, 0.6));
  float below = -0.1 - p.y;
  if (below > 0.0) {
    vec2 g = ground(vec2(p.x, -below), 0.42);
    col = mix(INK, checks(g * 2.2, INK, CREAM), 0.25 + 0.75 * smoothstep(0.0, 0.22, below));
    float run = g.x + 0.12 * sin(g.y * 1.7 + uTime * 0.8);
    vec3 pour = stripes(run * 16.0 + 2.5, fwidth(g.x * 16.0), PINK, ORANGE, YELLOW, LIME, PURPLE);
    col = mix(col, pour, 1.0 - smoothstep(0.155, 0.16 + fwidth(g.x), abs(run)));
  }
  return col;
}`,
  // The green spiral, its mouth ringed by the print's marbled waves.
  "mind-02": `
vec3 space(vec2 p, float r, float a, float a2) {
  float swirl = (1.35 * log(r) - uTime * 0.05 + uTravel * 0.22) * 11.14;
  float x = (a / (2.0 * PI) + 0.5) * 70.0 + swirl;
  float w = wide(x, (a2 / (2.0 * PI) + 0.5) * 70.0 + swirl);
  vec3 col = stripes(x, w, TEAL, LIME, TEAL * 0.82, CREAM, LIME * vec3(0.75, 0.95, 0.7));
  col = mix(col, INK, line(x, w, 1.1));
  // Rings of light come up the tunnel as you go down it.
  col *= 0.86 + 0.2 * sin(0.9 / r + uTravel * 2.6 - uTime * 0.5);
  float ahead = max(1.55 - uTravel, 0.02);
  float mouth = 0.215 * 1.55 / ahead * (1.0 + 0.03 * sin(a * 5.0 + uTime * 0.3));
  if (r > mouth) {
    vec2 q = p * 3.0 * max(ahead, 0.3);
    q += 0.5 * vec2(sin(q.y * 1.9 + uTime * 0.2), sin(q.x * 2.3 + 1.7 - uTime * 0.15));
    q += 0.28 * vec2(sin(q.y * 4.1 + 0.6), sin(q.x * 3.7 + 2.2));
    float m = (q.y + 0.55 * sin(q.x * 2.1)) * 2.2;
    vec3 wave = stripes(m, fwidth(m), PINK, PURPLE, ORANGE, PURPLE * 1.1, TEAL);
    wave = mix(wave, INK, line(m, fwidth(m), 1.1));
    float px = 1.0 / uUnit;
    col = mix(INK, wave, smoothstep(mouth + px * 2.0, mouth + px * 4.0, r));
  }
  return col;
}`,
  // Rainbow rings you fly along, over the pink and black zebra floor.
  "mind-03": `
vec3 space(vec2 p, float r, float a, float a2) {
  float deep = 0.75 / r + uTear * 0.6 * (hash(floor(p.y * 16.0) + floor(uTime * 20.0)) - 0.5);
  float x = deep * 2.1 + 0.5 * sin(a * 3.0 + deep * 0.7 + uTime * 0.2) + 0.3 * sin(a * 5.0 - deep * 1.1) + uTravel * 2.4;
  vec3 col = stripes(x, fwidth(deep * 2.1) * 1.25, PINK, YELLOW, PURPLE, TEAL, PURPLE * vec3(1.15, 1.0, 1.0));
  float below = -0.16 - p.y;
  if (below > 0.0) {
    vec2 g = ground(vec2(p.x, -below), 0.4);
    float z = g.x * 3.1 + 0.85 * (smoothstep(0.1, 0.9, tri(g.y * 1.15)) - 0.5);
    vec3 zebra = stripes(z + 2.5, fwidth(g.x * 3.1) + fwidth(g.y) * 1.2, INK, PINK, INK, CREAM, CREAM);
    col = mix(INK, zebra, 0.3 + 0.7 * smoothstep(0.0, 0.2, below));
  }
  return col;
}`,
  // Inside the record: black vinyl, its grooves lit in broken arcs.
  "mind-04": `
vec3 space(vec2 p, float r, float a, float a2) {
  float deep = 1.5 / r + uTravel * 2.0;
  float w = fwidth(1.5 / r);
  float ring = floor(deep);
  // The grooves carry the sound: they shiver on the beat.
  float f = fract(deep + (0.05 + 0.22 * uBeat) * sin(a * 48.0 + ring * 2.0 + uTime * 9.0) * smoothstep(0.1, 0.5, r));
  float turn = (hash(ring) - 0.5) * 0.35 * uTime + hash(ring + 7.0) * 6.28;
  float arcs = 2.0 + floor(hash(ring + 3.0) * 4.0);
  float around = sin((a + turn) * arcs) - 0.45 + 0.9 * hash(ring + 11.0);
  float groove = smoothstep(0.34 - w, 0.34, f) * (1.0 - smoothstep(0.66, 0.66 + w, f));
  groove *= smoothstep(0.0, arcs * 2.0 / (uUnit * r), around);
  vec3 ink = pick(ring, PINK, ORANGE, TEAL, YELLOW, PURPLE);
  vec3 col = mix(INK * 0.8, ink, groove * (1.0 - smoothstep(0.4, 1.0, w)));
  // The sheen that turns on a record under a lamp.
  col += 0.12 * pow(abs(sin(a + 0.6 + uTime * 0.06)), 24.0) * CREAM;
  // Its label, pink then yellow, round the hole.
  float lab = r / max(uHole, 1e-3);
  float lw = 1.5 / (uUnit * max(uHole, 1e-3));
  col = mix(col, PINK, 1.0 - smoothstep(2.9, 2.9 + lw, lab));
  col = mix(col, INK, 1.0 - smoothstep(2.45, 2.45 + lw, lab));
  col = mix(col, YELLOW, 1.0 - smoothstep(2.35, 2.35 + lw, lab));
  col = mix(col, INK * 0.8, 1.0 - smoothstep(1.95, 1.95 + lw, lab));
  return col;
}`,
  // Through the arch: night and its stars, then the print's clouds of colour.
  "mind-05": `
float petal(float a, float deep) {
  return (a / (2.0 * PI) + 0.5) * 5.0 + 0.55 * sin(deep * 1.1 + uTravel * 0.9 + a * 2.0) + 0.3 * sin(a * 5.0 + deep * 0.6 - uTime * 0.12);
}
vec3 space(vec2 p, float r, float a, float a2) {
  float deep = 0.8 / r;
  float x = petal(a, deep);
  float w = wide(x, petal(a2, deep));
  vec3 col = stripes(x, w, PURPLE, PINK, YELLOW, LIME * 0.9, TEAL);
  col = mix(col, INK, line(x, w, 1.4));
  vec2 far = vec2((a + PI) * 22.0 / PI, deep * 3.0 + uTravel * 2.4);
  vec2 in2 = fract(far) - 0.5;
  float tw = hash2(floor(far));
  float sp = abs(in2.x) * abs(in2.y) * 60.0 + length(in2) * 2.4;
  vec3 night = INK + CREAM * step(0.7, tw) * (1.0 - smoothstep(0.3, 0.6, sp)) * (0.7 + 0.3 * sin(uTime * 2.0 + tw * 40.0));
  float door = 0.3 + 0.05 * sin(a * 3.0 + uTime * 0.3) + 0.03 * sin(a * 7.0 - uTravel);
  float px = 1.5 / uUnit;
  col = mix(INK, col, smoothstep(door + px * 2.0, door + px * 3.0, r));
  col = mix(night, col, smoothstep(door, door + px, r));
  float below = -0.2 - p.y;
  if (below > 0.0) {
    vec2 g = ground(vec2(p.x, -below), 0.4);
    vec3 f = checks(vec2(g.x + g.y, g.x - g.y) * 1.5, INK, CREAM);
    col = mix(INK, f, 0.3 + 0.7 * smoothstep(0.0, 0.2, below));
  }
  return col;
}`,
};

const MAIN = `
/**
 * The hole's disk, seen from a little above. For a point q on the screen (in
 * shadow radii) this finds which part of the disk its light left from: the
 * bending formula of Beloborodov (2002), turned round by a few steps of
 * iteration. That is what lifts the far side of the disk up over the hole.
 * Lengths are in Schwarzschild radii; the shadow is 2.598 of them.
 */
vec4 disk(vec2 q) {
  const float ST = 0.42;
  const float CT = 0.9075;
  float l = max(length(q), 1e-3);
  float b = l * 2.598;
  vec2 e = q / l;
  float n = sqrt(ST * ST + e.y * e.y * CT * CT);
  float cp = -e.y * CT / n;
  float sp = ST / n;
  float R = b + 0.6;
  for (int i = 0; i < 6; i++) {
    float u = 1.0 / R;
    float ca = 1.0 - (1.0 - cp) * (1.0 - u);
    R = clamp(R * b / (R * sqrt(max(1.0 - ca * ca, 1e-3) / (1.0 - u))), 1.5, 40.0);
  }
  float lit = smoothstep(2.7, 3.3, R) * (1.0 - smoothstep(4.6, 8.6, R));
  if (lit <= 0.0) return vec4(0.0);
  vec2 at = vec2(sp * e.x, cp * CT - sp * e.y * ST);
  float az = atan(at.y, at.x);
  // Matter nearer in goes round faster. Two copies fade in and out in turn,
  // so the streaks never wind up into noise.
  float swirl = 0.0;
  for (int i = 0; i < 2; i++) {
    float ph = fract(uTime / 7.0 + 0.5 * float(i));
    float go = az - (ph - 0.5) * 7.0 * 5.5 / (R * sqrt(R));
    float s = 0.5 * sin(go * 2.0 + R * 3.1) + 0.32 * sin(go * 5.0 - R * 6.7 + 1.0) + 0.3 * sin(R * 17.0 + 1.6 * sin(go * 3.0));
    swirl += s * (1.0 - abs(ph * 2.0 - 1.0));
  }
  // The side coming towards you is brighter.
  float toward = 1.0 / (1.0 - 0.5 * CT * cos(az) * sqrt(3.0 / R));
  float power = lit * (0.72 + 0.5 * swirl) * pow(3.4 / R, 1.2) * toward * toward;
  vec3 ink = mix(INK_A, INK_B, 0.5 + 0.5 * sin(R * 5.0 + swirl * 3.0));
  vec3 c = mix(vec3(1.0, 0.72, 0.3), ink, smoothstep(3.9, 6.2, R));
  c = mix(c, vec3(1.0, 0.95, 0.84), clamp(power * 0.75 - 0.25, 0.0, 0.92));
  float alpha = clamp(power * 1.5, 0.0, 1.0);
  return vec4(c * min(power * 1.35, 1.25), alpha);
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCentre) / uUnit;
  float r = max(length(p), 1e-4);
  float a = atan(p.y, p.x);
  float px = 1.0 / uUnit;
  // Before the print opens: the dark it hangs in, with a few stars, and a
  // little of its own colour behind it.
  vec2 cell = floor(gl_FragCoord.xy * px / 0.035);
  vec2 at = fract(gl_FragCoord.xy * px / 0.035) - 0.5;
  vec2 off = 0.6 * (vec2(hash2(cell + 3.0), hash2(cell + 9.0)) - 0.5);
  float s = hash2(cell);
  vec3 dark = vec3(0.043, 0.031, 0.07);
  dark += CREAM * step(0.93, s) * (1.0 - smoothstep(0.02, 0.09, length(at - off))) * (0.35 + 0.65 * hash(s * 91.0)) * (0.8 + 0.2 * sin(uTime * 1.3 + s * 300.0));
  vec2 back = (gl_FragCoord.xy - uMid) / uUnit;
  float halo = exp(-dot(back, back) * 2.6);
  dark += mix(INK_B, INK_A, 0.5 + 0.5 * sin(atan(back.y, back.x) * 2.0 + uTime * 0.3)) * halo * 0.26;

  // The hole bends the light that passes it: what you see at r left from
  // nearer the line behind it, and inside the ring, from the other side.
  float hr = r / max(uHole, 1e-4);
  vec2 q = p * (1.0 - 2.1 / max(hr * hr, 0.6));
  // A touch sends a ring out through everything.
  if (uTap.z < 1.6) {
    vec2 from = q - uTap.xy;
    float d = max(length(from), 1e-3);
    float ring = d - uTap.z * 1.5;
    q += from / d * sin(ring * 26.0) * exp(-abs(ring) * 9.0 - uTap.z * 2.4) * 0.05;
  }
  float cr = cos(uRoll);
  float sr = sin(uRoll);
  q = vec2(q.x * cr + q.y * sr, q.y * cr - q.x * sr);
  float qr = max(length(q), 1e-4);
  vec3 world = space(q, qr, atan(q.y, q.x), atan(-q.y, -q.x));
  // It falls away into the dark round the hole, and at the corners.
  world *= mix(0.16, 1.0, smoothstep(uHole * 1.05, uHole * 3.4 + 0.1, r));
  world *= 1.0 - 0.28 * smoothstep(0.55, 1.25, r);
  // Held still, the colour drains out of it.
  world = mix(world, vec3(dot(world, vec3(0.3, 0.55, 0.15))) * vec3(0.92, 0.9, 1.0), uStop * 0.85);
  float hem = uOpen * burn(a);
  vec3 col = mix(world, dark, smoothstep(hem - 2.0 * px, hem + 2.0 * px, r));
  // The burning rim of the opening.
  float rim = abs(r - hem);
  col += vec3(1.0, 0.8, 0.45) * (exp(-rim * 60.0) + 0.25 * exp(-rim * 12.0)) * step(1e-4, uOpen) * (1.0 - smoothstep(0.7, 1.5, uOpen));

  // The hole itself: its shadow, the thin ring of light that went right
  // round it, and the disk across the front and up over the back.
  float lit = smoothstep(uHole * 0.6, uHole * 1.4, uOpen);
  if (hr < 4.2 && lit > 0.0) {
    float edge = px / uHole;
    col = mix(col, vec3(0.0), (1.0 - smoothstep(1.0 - edge, 1.0 + edge, hr)) * lit);
    float ring = abs(hr - 1.025);
    col += vec3(1.0, 0.86, 0.6) * (0.85 * exp(-ring * 60.0) + 0.16 * exp(-ring * 7.0) * step(1.0, hr)) * lit;
    vec4 d = disk(p / uHole);
    col = col * (1.0 - d.a * lit) + d.rgb * lit;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export const spaceShader = (id: WorldId) =>
  SHARED +
  BURN +
  SPACES[id] +
  MAIN.replace(/INK_A/g, INKS[id][0]).replace(/INK_B/g, INKS[id][1]);
