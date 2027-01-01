/**
 * The sky behind the shop: the very stars and nebula of the flight round the
 * black hole (SKY_GLSL), with no hole in the way. The page's scroll turns
 * the camera, so the stars trail exactly as they do in the flight.
 *
 * On top of it, supernovas. Each is what a telescope keeps of one: a point
 * that outshines everything for a moment, a thin shock running ahead, and
 * behind it a ragged shell of glowing filaments that spreads and cools. The
 * shock shoves the starlight it crosses aside, so the sky takes the blow.
 */
import {
  createFullscreenGlAsync,
  disposeFullscreenGl,
  type FullscreenGl,
} from "./fullscreenGl";
import { SKY_GLSL, STARS_EXTENSION } from "./stars";
import type { Vec3 } from "./voyageGl";

/** How many supernovas can be in the sky at once. */
export const NOVAS = 4;

const FRAGMENT = `${STARS_EXTENSION}
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uPx;       // buffer pixels per CSS pixel
uniform float uPlain;    // sky per CSS pixel
uniform float uTime;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform vec3 uTurn;      // how far the view turned under the shutter
uniform vec3 uPointer;   // CSS pixels from the middle, and how present
uniform vec4 uNova[${NOVAS}];  // x, y (CSS pixels from the middle), radius, seed
uniform vec4 uGlow[${NOVAS}];  // colour, strength
uniform float uFlash[${NOVAS}];
uniform vec4 uTint;      // the light of what you are looking at, and how much

${SKY_GLSL}
// One supernova's light at d CSS pixels from it.
vec3 supernova(vec2 d, vec4 nova, vec4 glow, float flash) {
  float r = length(d);
  float radius = nova.z;
  if (r > radius * 1.5 + 160.0 * flash) return vec3(0.0);
  vec2 way = d / max(r, 1e-3);
  // The shell: never a clean circle, lumpy the way real remnants are.
  float lumps = fbm(way * 1.7 + nova.w);
  float at = r / (radius * (0.74 + 0.5 * lumps));
  float shell = at < 1.0 ? exp(-(1.0 - at) * (1.0 - at) * 16.0) : exp(-(at - 1.0) * (at - 1.0) * 90.0);
  // Filaments: the creases of two noises, drawn out along the blast.
  vec2 cell = way * (5.0 + at * 2.2) + nova.w * 1.7;
  vec2 warp = vec2(noise(cell * 1.3), noise(cell * 1.3 + 9.1)) * 1.4;
  float thread = 1.0 - abs(2.0 * fbm(cell * 1.5 + warp) - 0.96);
  float fine = 1.0 - abs(2.0 * noise(cell * 4.3 + warp * 2.0) - 1.0);
  // Knots along the threads, so no strand glows evenly end to end.
  float knots = 0.35 + 1.1 * noise(cell * 2.6 + 4.0);
  float strands = (pow(clamp(thread, 0.0, 1.0), 16.0) * 1.5 + pow(fine, 12.0) * 0.45) * knots;
  // The front edge is hottest; the gas left behind keeps the piece's colour.
  vec3 hot = mix(glow.rgb, vec3(1.0, 0.95, 0.88), 0.6);
  vec3 cool = mix(glow.rgb, vec3(0.75, 0.2, 0.5), 0.3);
  vec3 light = mix(cool, hot, smoothstep(0.7, 1.05, at)) * shell * (0.16 + strands);
  light += cool * 0.22 * exp(-at * at * 1.4);
  float front = r - radius * 1.16;
  light += hot * exp(-abs(front) / (1.6 + radius * 0.008)) * (0.12 + 0.5 * flash) * (0.5 + lumps);
  // The star itself, and the cross any telescope gives something so bright.
  float star = exp(-r / (5.0 + 26.0 * flash)) + 0.5 * flash * exp(-r / (radius * 0.4 + 30.0));
  float cross = exp(-abs(d.x) * 0.8 - abs(d.y) / (20.0 + 130.0 * flash))
              + exp(-abs(d.y) * 0.8 - abs(d.x) / (20.0 + 130.0 * flash));
  light += mix(hot, vec3(1.0), 0.5) * (star * (0.35 + 1.3 * flash) + cross * (0.2 + 0.9 * flash));
  return light * glow.a;
}

// Gas in front of the far nebula: lit violet by itself, and by the hoodie
// you have come to in that print's own colour.
vec3 veil(vec3 d) {
  vec2 at = vec2(d.x * 1.35 + d.z * 0.8, d.y * 1.35 - d.z * 0.6);
  float cloud = fbm(at + vec2(4.7, uTime * 0.004));
  float grain = fbm(at * 3.4 + cloud * 1.6 + 11.0);
  float thick = pow(smoothstep(0.40, 0.86, cloud * 0.72 + grain * 0.34), 1.5);
  // Lanes of cold dust, as in the real thing: they give it its depth.
  float lane = smoothstep(0.30, 0.62, grain);
  vec3 lit = mix(vec3(0.30, 0.10, 0.52), uTint.rgb * 0.62, uTint.a);
  vec3 deep = mix(vec3(0.06, 0.16, 0.36), uTint.rgb * vec3(0.30, 0.24, 0.42), uTint.a * 0.7);
  return mix(deep, lit, grain) * thick * (0.35 + 0.65 * lane) * 0.62;
}
// A few near stars, big enough to flare the way a lens makes them.
vec3 bright(vec3 d) {
  vec4 h;
  float flux;
  vec3 way = starNear(d, 9, 4.0, h, flux);
  if (flux <= 0.0 || h.z < 0.66) return vec3(0.0);
  vec2 q = abs(vec2(dot(way, uRight), dot(way, uUp))) / uPlain;
  float r = length(q);
  float big = 0.45 + 0.55 * h.w;
  float light = exp(-r / (1.3 * big)) * 1.5 + 0.13 * exp(-r / (15.0 * big));
  light += (exp(-q.x * 1.3 - q.y / (13.0 * big)) + exp(-q.y * 1.3 - q.x / (13.0 * big))) * 0.42;
  vec3 hue = h.x < 0.4 ? vec3(0.72, 0.84, 1.0) : h.x < 0.7 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.70, 0.90);
  return hue * light * big * (0.86 + 0.14 * sin(uTime * (0.7 + h.y) + h.x * 40.0));
}

void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uPx;
  vec2 seen = p;
  vec3 blast = vec3(0.0);
  float lit = 0.0;
  for (int i = 0; i < ${NOVAS}; i++) {
    if (uGlow[i].a < 0.004) continue;
    vec2 d = p - uNova[i].xy;
    float r = length(d);
    float radius = uNova[i].z;
    blast += supernova(d, uNova[i], uGlow[i], uFlash[i]);
    // Starlight piles up along the shock: pushed out, and brightened.
    float wide = radius * 0.2 + 14.0;
    float bump = exp(-(r - radius * 1.1) * (r - radius * 1.1) / (wide * wide)) * uGlow[i].a;
    seen -= d / max(r, 1.0) * bump * min(radius * 0.16, 46.0);
    lit += bump;
  }
  vec3 v = uFwd + uPlain * (seen.x * uRight + seen.y * uUp);
  float size = length(v);
  vec3 d = v / size;
  // How the sky's direction changes per CSS pixel; no lens, so exactly.
  vec3 jx = uPlain * (uRight - d * dot(d, uRight)) / size;
  vec3 jy = uPlain * (uUp - d * dot(d, uUp)) / size;
  float a = dot(jx, jx);
  float b = dot(jx, jy);
  float c = dot(jy, jy);
  vec3 swept = cross(uTurn, v);
  vec2 moved = (uPlain * seen * dot(swept, uFwd) - vec2(dot(swept, uRight), dot(swept, uUp))) / uPlain;
  vec2 near = p - uPointer.xy;
  float lamp = uPointer.z * exp(-dot(near, near) / 26000.0);
  vec3 stars = starField(d, jx, jy, vec4(a, b, c, a * c - b * b), moved, 1.0, uPlain, uTime);
  vec3 colour = (sky(d) + veil(d)) * (1.0 + 0.7 * lamp) + bright(d) + stars * (1.0 + 1.6 * lamp + 1.4 * min(lit, 1.0));
  // Same exposure as the flight: brightness rolls off, colour stays.
  float lum = dot(blast, vec3(0.2126, 0.7152, 0.0722));
  colour += blast * (1.0 - exp(-lum * 1.5)) / max(lum, 1e-4) * 0.9;
  vec2 ndc = p / (0.5 * min(uRes.x, uRes.y) / uPx);
  colour *= max(0.5, 1.0 - 0.1 * dot(ndc * 0.6, ndc * 0.6));
  gl_FragColor = vec4(min(colour, vec3(1.0)), 1.0);
}
`;

const UNIFORMS = [
  "uRes",
  "uPx",
  "uPlain",
  "uTime",
  "uRight",
  "uUp",
  "uFwd",
  "uTurn",
  "uPointer",
  "uNova",
  "uGlow",
  "uFlash",
  "uTint",
];

export type ShopSkyGl = FullscreenGl;

export const createShopSkyGl = (canvas: HTMLCanvasElement) =>
  createFullscreenGlAsync(canvas, FRAGMENT, UNIFORMS, "high-performance");

export function drawShopSky(
  state: ShopSkyGl,
  frame: {
    width: number;
    height: number;
    pixel: number;
    plain: number;
    time: number;
    right: Vec3;
    up: Vec3;
    forward: Vec3;
    turn: Vec3;
    pointer: Vec3;
    /** NOVAS of each: 4, 4 and 1 numbers a supernova. */
    nova: Float32Array;
    glow: Float32Array;
    flash: Float32Array;
    /** A colour the gas is lit in, and how far (0 to 1). */
    tint: readonly [number, number, number, number];
  },
) {
  const { gl, uniforms: u } = state;
  gl.viewport(0, 0, frame.width, frame.height);
  gl.uniform2f(u.uRes, frame.width, frame.height);
  gl.uniform1f(u.uPx, frame.pixel);
  gl.uniform1f(u.uPlain, frame.plain);
  gl.uniform1f(u.uTime, frame.time);
  gl.uniform3fv(u.uRight, frame.right);
  gl.uniform3fv(u.uUp, frame.up);
  gl.uniform3fv(u.uFwd, frame.forward);
  gl.uniform3fv(u.uTurn, frame.turn);
  gl.uniform3fv(u.uPointer, frame.pointer);
  gl.uniform4fv(u.uNova, frame.nova);
  gl.uniform4fv(u.uGlow, frame.glow);
  gl.uniform1fv(u.uFlash, frame.flash);
  gl.uniform4f(u.uTint, ...frame.tint);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export const disposeShopSkyGl = disposeFullscreenGl;
