/**
 * Dust in space around the flight: specks fixed in the world, so when the
 * camera moves they stream past it (each trailing a tapering tail as long
 * as it moved while the shutter was open, trail.ts) while the hole stays put. Nearby things moving past is
 * what tells the eye that you are the one moving.
 *
 * The field is procedural and endless: space is cut into cubes, each holding
 * at most one speck at a spot fixed by hashing the cube's coordinates.
 * Several sizes of cube, each faded in around the camera distance it suits,
 * keep the dust about as dense on screen far out as close in.
 *
 * Only dust between the camera and the hole is drawn, never past it, and
 * none inside 2.3M, so leaving it unlensed is invisible.
 */
import type { Camera, Vec3 } from "./voyageGl";

const CELLS = [12, 4, 1.3, 0.45, 0.15];
const REACH = 6;
const CHANCE = 0.45;

function hash(x: number, y: number, z: number, salt: number) {
  let h =
    (Math.imul(x, 374761393) ^
      Math.imul(y, 668265263) ^
      Math.imul(z, 1440662683) ^
      Math.imul(salt, 1274126177)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Mostly white, some blue-white, a few warm, like the sky behind. */
const TINTS = [
  "rgb(255, 250, 242)",
  "rgb(255, 250, 242)",
  "rgb(196, 214, 255)",
  "rgb(255, 222, 178)",
];
/** Longest tail, as a fraction of the canvas's shorter side. */
const LONGEST = 0.22;

export type DustFrame = {
  width: number;
  height: number;
  /** Canvas pixels per unit of the view (as uUnit in the shader). */
  unit: number;
  /** The view's centre, as a fraction of the height from the top. */
  centreY: number;
  /** 0..1: the fall to black takes the dust with it. */
  fade: number;
  /** Stretches the movement since `previous` to a full shutter. */
  stretch: number;
};

export function drawDust(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  previous: Camera,
  frame: DustFrame,
) {
  ctx.clearRect(0, 0, frame.width, frame.height);
  if (frame.fade >= 1) return;
  const cx = frame.width / 2;
  const cy = frame.height * frame.centreY;
  const ideal = 0.07 * camera.distance;
  const toHole: Vec3 = [
    -camera.position[0] / camera.distance,
    -camera.position[1] / camera.distance,
    -camera.position[2] / camera.distance,
  ];
  const project = (view: Camera, point: Vec3) => {
    const v: Vec3 = [
      point[0] - view.position[0],
      point[1] - view.position[1],
      point[2] - view.position[2],
    ];
    const z = dot(v, view.forward);
    if (z < 0.05) return null;
    const k = frame.unit / (z * view.tanHalf);
    return { x: cx + dot(v, view.right) * k, y: cy - dot(v, view.up) * k, z };
  };
  const longest = Math.min(frame.width, frame.height) * LONGEST;
  CELLS.forEach((size, layer) => {
    const weight = Math.exp(-((Math.log(size / ideal) / 0.85) ** 2));
    if (weight < 0.04) return;
    const reach = REACH * size;
    const [px, py, pz] = camera.position;
    const ix = Math.floor(px / size);
    const iy = Math.floor(py / size);
    const iz = Math.floor(pz / size);
    for (let x = ix - REACH; x <= ix + REACH; x += 1)
      for (let y = iy - REACH; y <= iy + REACH; y += 1)
        for (let z = iz - REACH; z <= iz + REACH; z += 1) {
          if (hash(x, y, z, layer) > CHANCE) continue;
          const point: Vec3 = [
            (x + hash(x, y, z, layer + 11)) * size,
            (y + hash(x, y, z, layer + 23)) * size,
            (z + hash(x, y, z, layer + 37)) * size,
          ];
          const v: Vec3 = [point[0] - px, point[1] - py, point[2] - pz];
          const r = Math.hypot(v[0], v[1], v[2]);
          if (r > reach || Math.hypot(...point) < 2.3) continue;
          // Never past the hole: only what floats between it and you.
          if (dot(v, toHole) > 0.8 * camera.distance) continue;
          const now = project(camera, point);
          if (!now) continue;
          const then = project(previous, point) ?? now;
          const alpha =
            weight *
            smooth(reach, reach * 0.55, r) *
            smooth(0.1 * size, 0.6 * size, r) *
            (1 - frame.fade) *
            0.9;
          if (alpha < 0.02) continue;
          let dx = (then.x - now.x) * frame.stretch;
          let dy = (then.y - now.y) * frame.stretch;
          let length = Math.hypot(dx, dy);
          if (length > longest) {
            dx *= longest / length;
            dy *= longest / length;
            length = longest;
          }
          const half =
            Math.min(
              3.4,
              Math.max(
                0.8,
                (size * frame.unit * 0.032) / (now.z * camera.tanHalf),
              ),
            ) / 2;
          ctx.fillStyle =
            TINTS[Math.floor(hash(x, y, z, layer + 51) * TINTS.length)]!;
          // The speck itself, then its tail: full width at the speck, a
          // point where it was when the shutter opened.
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(now.x, now.y, half, 0, Math.PI * 2);
          ctx.fill();
          if (length < half * 2) continue;
          const nx = (-dy / length) * half;
          const ny = (dx / length) * half;
          ctx.globalAlpha = alpha * 0.6;
          ctx.beginPath();
          ctx.moveTo(now.x + nx, now.y + ny);
          ctx.lineTo(now.x + dx, now.y + dy);
          ctx.lineTo(now.x - nx, now.y - ny);
          ctx.fill();
        }
  });
  ctx.globalAlpha = 1;
}
