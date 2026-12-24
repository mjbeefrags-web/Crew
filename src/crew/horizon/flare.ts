/**
 * Flares: a knot of hot gas that falls into the disk, orbits the hole and is
 * drawn out into an arc, because the gas nearer in goes round faster (the
 * hot spots seen round real black holes do this). One comes by itself every
 * so often; touching the hole throws one in.
 */
export const FLARE_GLSL = `
uniform vec4 uFlare; // where round the disk, how far out, how bright, how old
// How much hotter the gas is here. t is the disk's own time.
float flareAt(float rh, float phi, float omega, float timeScale) {
  if (uFlare.z <= 0.001) return 0.0;
  float at = phi - uFlare.x - omega * uFlare.w * timeScale;
  at = atan(sin(at), cos(at));
  float along = at / (0.3 + 0.1 * uFlare.w);
  float across = (rh - uFlare.y) / 1.5;
  return uFlare.z * exp(-along * along - across * across);
}
`;

export type Flare = readonly [number, number, number, number];
const NONE: Flare = [0, 8, 0, 0];

/** Seconds a flare lasts, and between the ones that come by themselves. */
const LIFE = 7;
const EVERY = 13;

export function createFlares(first = 5) {
  let phi = 0;
  let radius = 8.5;
  let bright = 0;
  let born = Number.NEGATIVE_INFINITY;
  let next = first;
  let count = 0;
  const strike = (time: number, strength = 3.4) => {
    count += 1;
    // Somewhere new each time, without chance: the same every visit.
    phi = (count * 2.4) % (Math.PI * 2);
    radius = 7.6 + ((count * 0.618) % 1) * 2.4;
    bright = strength;
    born = time;
    next = time + EVERY;
  };
  return {
    strike,
    /** The flare to draw at `time`, in seconds. */
    at(time: number): Flare {
      if (time >= next) strike(time, 2.2);
      const age = time - born;
      if (age < 0 || age > LIFE) return NONE;
      const fade = Math.min(1, age / 0.35) * (1 - age / LIFE) ** 1.5;
      return [phi, radius, bright * fade, age];
    },
  };
}
