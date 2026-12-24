import { DUST, type Law } from "./laws";

/**
 * What hangs in each world's air: sand that falls (and rises, when time runs
 * back), hearts going up a feed, pixels that can't settle, rings of sound,
 * stars. One draw call; the graphics chip moves them, so they cost the page
 * nothing.
 */
const VERTEX = `
attribute vec4 aSeed;
uniform vec2 uSize;
uniform vec2 uWay;
uniform vec2 uLean;
uniform float uUnit;
uniform float uTravel;
uniform float uTime;
uniform float uBeat;
varying float vAlpha;
varying vec3 vInk;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float w = aSeed.w;
  float z = mod(aSeed.z * 8.0 - uTravel, 8.0) + 0.14;
  vec2 p = aSeed.xy * vec2(2.8, 2.0);
  float grow = 1.0;
  if (KIND == 0) {
    p.y = mod(p.y - uTime * (0.3 + 0.4 * w) + 2.0, 4.0) - 2.0;
    grow = 0.6;
  } else if (KIND == 1) {
    p.y = mod(p.y + uTime * (0.12 + 0.18 * w) + 2.0, 4.0) - 2.0;
    p.x += 0.09 * sin(uTime * 1.3 + w * 40.0);
    grow = 1.5;
  } else if (KIND == 2) {
    float jump = floor(uTime * 1.4 + w * 9.0);
    p += 0.35 * (vec2(hash(jump + w * 71.0), hash(jump + w * 37.0)) - 0.5);
    grow = 0.7 + hash(jump * 1.7 + w);
  } else if (KIND == 3) {
    grow = 1.0 + 2.2 * uBeat * w;
  } else {
    grow = 0.7 + 0.7 * abs(sin(uTime * (0.7 + w) + w * 50.0));
  }
  vec2 at = uWay + (p - uLean) / z * uUnit;
  gl_Position = vec4(at / uSize * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = clamp((0.011 + 0.016 * w) * grow * uUnit / z, 1.5, 56.0);
  vAlpha = smoothstep(1.1, 1.8, uTravel) * smoothstep(0.14, 0.7, z) * (1.0 - smoothstep(5.0, 8.0, z)) * 0.9;
  float k = floor(w * 4.99);
  vInk = k < 1.0 ? vec3(0.98, 0.21, 0.62) : k < 2.0 ? vec3(1.0, 0.77, 0.1) : k < 3.0 ? vec3(0.96, 0.925, 0.83) : k < 4.0 ? vec3(0.13, 0.76, 0.75) : vec3(1.0, 0.45, 0.07);
}`;

const FRAGMENT = `
precision mediump float;
uniform float uStop;
varying float vAlpha;
varying vec3 vInk;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float on;
  if (KIND == 0) on = 1.0 - smoothstep(0.6, 1.0, length(c));
  else if (KIND == 1) {
    vec2 h = vec2(c.x, -c.y + 0.12) * 1.28;
    float k = h.x * h.x + h.y * h.y - 0.62;
    on = 1.0 - smoothstep(-0.02, 0.06, k * k * k - h.x * h.x * h.y * h.y * h.y);
  } else if (KIND == 2) on = step(max(abs(c.x), abs(c.y)), 0.72);
  else if (KIND == 3) on = 1.0 - smoothstep(0.08, 0.2, abs(length(c) - 0.74));
  else on = 1.0 - smoothstep(0.85, 1.0, sqrt(abs(c.x)) + sqrt(abs(c.y)));
  vec3 ink = mix(vInk, vec3(dot(vInk, vec3(0.33))), uStop * 0.85);
  gl_FragColor = vec4(ink, 1.0) * on * vAlpha;
}`;

export const dustShaders = (law: Law) =>
  [VERTEX, FRAGMENT].map((source) =>
    source.replace(/KIND/g, String(DUST[law])),
  ) as [string, string];

/** Evenly scattered without a pattern: the same dust every visit. */
export function dustSeeds(count: number): Float32Array {
  const seeds = new Float32Array(count * 4);
  const spread = [0.7548777, 0.5698403, 0.8191725, 0.618034];
  for (let i = 0; i < count; i += 1)
    for (let k = 0; k < 4; k += 1) {
      const v = (0.5 + (i + 1) * spread[k]!) % 1;
      seeds[i * 4 + k] = k < 2 ? v * 2 - 1 : v;
    }
  return seeds;
}
