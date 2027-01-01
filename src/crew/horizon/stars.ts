/**
 * Stars, as a telescope would see them: points of light, never shapes.
 *
 * A star is far too distant to have a size, so gravity can't smear one the
 * way it smears the lettering or the gas. What lensing does to a star is
 * move it, split it in two across the hole, and brighten or dim each image
 * by how much sky the lens has magnified there. So both shaders draw stars
 * in screen space: from the sky coordinate a pixel's ray ends at, and how
 * fast that coordinate changes from pixel to pixel (the lens's Jacobian),
 * they work out how many pixels away the star's image is, and draw the same
 * small round glow whatever the lens is doing. Its light is scaled by the
 * magnification, 1 / |det J|.
 *
 * Brightness follows a steep power law (many faint, few bright), colours
 * run from blue-white to orange like real star temperatures, and each star
 * scintillates on its own clock.
 *
 * STARS_GLSL is shared by the hero (webgl.ts) and the flight (voyageGl.ts);
 * createStarField is the same sky for the 2D canvas.
 */

/** Needed by dFdx / dFdy; fullscreenGl.ts switches it on. First in a shader. */
export const STARS_EXTENSION =
  "#extension GL_OES_standard_derivatives : enable\n";

export const STARS_GLSL = `
vec4 starRand(vec3 p) {
  vec4 q = fract(vec4(p.xyzx) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
// Star temperatures: mostly white, some blue-white, some yellow and orange.
vec3 starTint(float h) {
  vec3 c = mix(vec3(0.68, 0.79, 1.0), vec3(0.93, 0.95, 1.0), smoothstep(0.0, 0.35, h));
  c = mix(c, vec3(1.0, 0.93, 0.8), smoothstep(0.45, 0.75, h));
  return mix(c, vec3(1.0, 0.76, 0.52), smoothstep(0.82, 1.0, h));
}
// One star's light at d CSS pixels from it. flux 0..1 is its brightness,
// gain the lens's magnification, reach the distance its glow must end by.
vec3 starLight(vec2 d, float flux, vec4 h, float gain, float reach, float time) {
  float r2 = dot(d, d);
  if (r2 > reach * reach) return vec3(0.0);
  float r = sqrt(r2);
  // Scintillation: three slow, unrelated beats, so no star blinks.
  float s = sin(time * (1.1 + 1.7 * h.z) + h.x * 40.0)
          + sin(time * (2.3 + 2.1 * h.w) + h.y * 60.0)
          + sin(time * (0.37 + 0.5 * h.x) + h.z * 50.0);
  float twinkle = 1.0 + s * mix(0.17, 0.09, flux);
  float sigma = 0.62 + 0.5 * flux;
  float core = exp(-r2 / (2.0 * sigma * sigma));
  float halo = flux * 0.16 / (1.0 + r2 * 0.35);
  // Only the few brightest show the faint cross a telescope gives them.
  float glint = smoothstep(0.55, 1.0, flux * twinkle) * 0.3;
  float cross = exp(-abs(d.x) * 2.6 - abs(d.y) * 0.42) + exp(-abs(d.y) * 2.6 - abs(d.x) * 0.42);
  float light = (0.2 + 0.95 * flux) * core + halo + glint * cross;
  return starTint(h.w) * light * twinkle * gain * smoothstep(reach, reach * 0.45, r);
}
`;

/**
 * The whole sky of the flight: its nebula, and three layers of stars that
 * trail when the view turns. The flight (voyageGl.ts) bends it round the
 * hole; the shop (shopSkyGl.ts) looks at it plain. Same seeds, same stars.
 */
export const SKY_GLSL = `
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

// The sky's nebula (triplanar, so it has no seams), looked up by direction.
vec3 sky(vec3 d) {
  vec3 w = abs(d);
  w /= (w.x + w.y + w.z);
  float n = fbm(d.yz * 2.2) * w.x + fbm(d.zx * 2.2 + 3.1) * w.y + fbm(d.xy * 2.2 + 7.3) * w.z;
  vec3 col = mix(vec3(0.025, 0.018, 0.05), vec3(0.2, 0.06, 0.28), smoothstep(0.42, 0.8, n));
  col += vec3(0.55, 0.12, 0.38) * pow(smoothstep(0.58, 0.9, n), 2.0) * 0.45;
  return col;
}

${STARS_GLSL}
// The star nearest direction d on one layer of the sky: directions are laid
// on a cube, each face cut into n by n cells holding at most one star. Gives
// the way from d to it, and its brightness (0 where the cell is empty).
vec3 starNear(vec3 d, int l, float n, out vec4 h, out float flux) {
  vec3 m = abs(d);
  float face = m.x > m.y && m.x > m.z ? 0.0 : m.y > m.z ? 1.0 : 2.0;
  vec3 v = face < 0.5 ? d.yzx : face < 1.5 ? d.zxy : d;
  vec2 uv = v.xy / abs(v.z);
  float side = face + (v.z < 0.0 ? 3.0 : 0.0);
  vec2 id = floor(uv * n);
  h = starRand(vec3(id, side * 7.0 + float(l) * 53.0 + 3.0));
  vec4 k = starRand(vec3(id + 91.7, side * 11.0 + float(l) * 71.0 + 5.0));
  flux = l == 0 ? 0.45 + 0.55 * k.y * k.y : l == 1 ? 0.12 + 0.3 * k.y * k.y : 0.1 * k.y + 0.004;
  if (k.x > 0.62) flux = 0.0;
  vec2 at = (id + 0.5 + (h.xy - 0.5) * 0.5) / n;
  vec3 w = normalize(vec3(at, v.z < 0.0 ? -1.0 : 1.0));
  return (face < 0.5 ? w.zxy : face < 1.5 ? w.yzx : w) - d;
}

// The stars round direction d, all three layers. jx and jy are how far d
// turns from one CSS pixel to the next, right and up; m holds their dot
// products (xx, xy, yy) and determinant; moved is how far, in CSS pixels, a
// star's image went while the shutter was open; plain is the sky per pixel
// where nothing bends it.
vec3 starField(vec3 d, vec3 jx, vec3 jy, vec4 m, vec2 moved, float gain, float plain, float time) {
  float a = m.x;
  float b = m.y;
  float c = m.z;
  float det = m.w;
  float p;
  float q;
  float far = length(moved);
  vec3 sum = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float n = l == 0 ? 5.0 : l == 1 ? 12.0 : 27.0;
    float reach = 0.16 / (n * plain);
    vec4 h;
    float flux;
    vec3 to = starNear(d, l, n, h, flux);
    if (flux > 0.0) {
      p = dot(to, jx);
      q = dot(to, jy);
      sum += starLight(vec2(c * p - b * q, a * q - b * p) / det, flux, h, gain, reach, time);
    }
    // The trail, in three stretches: each looks for its star from further
    // along, so one can run well past the cell the star sits in.
#ifndef CREW_LITE
    float len = min(far, min(90.0, reach * 4.5));
    if (len < 1.2) continue;
    vec2 along = moved / far;
    for (int k = 0; k < 3; k++) {
      vec2 ahead = along * len * (float(k) + 0.5) / 3.0;
      to = starNear(normalize(d + jx * ahead.x + jy * ahead.y), l, n, h, flux);
      if (flux <= 0.0) continue;
      p = dot(to, jx);
      q = dot(to, jy);
      vec2 px = ahead + vec2(c * p - b * q, a * q - b * p) / det;
      float s = dot(px, along) / len;
      if (s < float(k) / 3.0 || s >= float(k + 1) / 3.0) continue;
      float aside = px.x * along.y - px.y * along.x;
      // Thins and fades toward the tail. A faster star is spread thinner,
      // but less than film would: the line is what carries the speed.
      float wide = (0.55 + 0.45 * flux) * (1.0 - 0.55 * s);
      float line = exp(-aside * aside / (2.0 * wide * wide)) * (1.0 - s) * (1.0 - s);
      sum += starTint(h.w) * line * gain * (0.16 + 0.8 * flux)
        * smoothstep(1.2, 8.0, len) / (1.0 + len * 0.006);
    }
#endif
  }
  return sum;
}
`;

/* ------------------------------------------------------------------ */
/* 2D canvas                                                           */
/* ------------------------------------------------------------------ */

type Star = {
  x: number;
  y: number;
  flux: number;
  colour: string;
  phase: number;
  rate: number;
};

/** The sky's slow turn behind the hole, CSS pixels a second (right, down). */
export const SKY_DRIFT = [-2.6, 0.8] as const;
/** Einstein ring of the hero's backdrop, in shadow radii (see webgl.ts). */
const EINSTEIN = 2.35;

const COLOURS = ["#b4ccff", "#eef2ff", "#fff6e6", "#ffeccb", "#ffc890"];

/**
 * Where a point-mass lens puts a star that really sits `beta` from the hole
 * (both in Einstein radii): the main image, the fainter one on the far
 * side, and how much each is magnified.
 */
export function lensStar(beta: number) {
  const b = Math.max(beta, 1e-3);
  const root = Math.sqrt(b * b + 4);
  const total = (b * b + 2) / (b * root);
  return {
    outer: (b + root) / 2,
    inner: (root - b) / 2,
    outerGain: (total + 1) / 2,
    innerGain: (total - 1) / 2,
  };
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

export function createStarField(random: () => number = Math.random) {
  let stars: Star[] = [];
  let width = 0;
  let height = 0;
  let time = 0;
  return {
    resize(nextWidth: number, nextHeight: number) {
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      const count = Math.round(Math.min(260, (width * height) / 3400));
      stars = Array.from({ length: count }, () => ({
        x: random() * width,
        y: random() * height,
        flux: random() ** 5,
        colour: COLOURS[Math.floor(random() * COLOURS.length)]!,
        phase: random() * Math.PI * 2,
        rate: 0.8 + random() * 1.8,
      }));
    },
    draw(
      ctx: CanvasRenderingContext2D,
      dt: number,
      cx: number,
      cy: number,
      shadow: number,
    ) {
      time += dt;
      const ring = shadow * EINSTEIN;
      const dot = (
        x: number,
        y: number,
        star: Star,
        gain: number,
        light: number,
      ) => {
        const alpha = Math.min(1, (0.28 + 0.72 * star.flux) * light * gain);
        if (alpha < 0.04) return;
        const r = 0.65 + star.flux * 0.75;
        ctx.fillStyle = star.colour;
        if (star.flux > 0.3) {
          for (const [spread, share] of [
            [4.2, 0.04],
            [2.8, 0.07],
            [1.8, 0.16],
          ] as const) {
            ctx.globalAlpha = alpha * share;
            ctx.beginPath();
            ctx.arc(x, y, r * spread, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      for (const star of stars) {
        const dx = wrap(star.x + SKY_DRIFT[0] * time, width) - cx;
        const dy = wrap(star.y + SKY_DRIFT[1] * time, height) - cy;
        const from = Math.hypot(dx, dy) || 1;
        const image = lensStar(from / ring);
        const light =
          1 +
          0.16 * Math.sin(time * star.rate + star.phase) +
          0.12 * Math.sin(time * star.rate * 2.3 + star.phase * 3);
        const ux = dx / from;
        const uy = dy / from;
        const out = image.outer * ring;
        dot(cx + ux * out, cy + uy * out, star, image.outerGain, light);
        const back = image.inner * ring;
        if (back > shadow * 1.1)
          dot(cx - ux * back, cy - uy * back, star, image.innerGain, light);
      }
      ctx.globalAlpha = 1;
    },
  };
}
