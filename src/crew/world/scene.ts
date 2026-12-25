import cut from "./scenes.json";

/**
 * Where everything in a print's world stands, and the camera that goes in.
 *
 * Units are prints: the print is one unit tall, centred, y up, and hangs one
 * unit in front of the camera. Each cutout (scripts/cut-worlds.py) stands at
 * its own depth but is scaled by it, so from the starting point they line up
 * into the print exactly. One step forward and the picture comes apart.
 */
export type WorldId = keyof typeof cut;
/** The world built for a piece's print, if there is one. */
export { worldOf } from "./laws";

type Cutout = { at: number[]; size: number[]; depth: number; uv: number[] };
type Cut = {
  width: number;
  portal: number[];
  cutouts: Record<string, Cutout>;
  drift: string[];
};

export type Piece = {
  /** What it is: its name in the cut. */
  name: string;
  /** Position and size in space. */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  uv: readonly number[];
  /** How much it bobs and turns by itself; 0 for what holds the print up. */
  loose: number;
  phase: number;
  /** Radians a second round the line to the hole: the nearer the hole, the
   *  faster, like anything falling into one. 0 for what makes up the print. */
  orbit: number;
};

export type Scene = {
  width: number;
  /** The way in: the point of the print the camera flies through. */
  portal: readonly [number, number];
  /** Far to near, ready to draw in order. */
  pieces: readonly Piece[];
};

/** How far the journey goes, in print units. The hole is just past it. */
export const JOURNEY = 12;
/** How much further the fall into the hole goes, before the next world. */
export const FALL = 1.2;
/** The hole's radius on screen, in print units: it comes up as you near it,
 *  and by the end of the fall it is wider than any screen. */
export const holeRadius = (travel: number) =>
  0.32 / Math.max(JOURNEY + 1.25 - travel, 0.05) + 0.012;
/** Where you come in: past the print itself, with its world all around. */
export const ENTER = 1.5;
/** Where the first glide stops, well inside. */
export const INSIDE = 2.7;

const FIXED = /^(title|frame|tag|head|figure|city|loading)/;

export function sceneFor(id: WorldId): Scene {
  const { width, portal, cutouts, drift } = cut[id] as unknown as Cut;
  const [px, py] = portal;
  const pieces: Piece[] = Object.entries(cutouts).map(([name, c], i) => ({
    name,
    x: c.at[0] * c.depth,
    y: c.at[1] * c.depth,
    z: c.depth,
    w: c.size[0] * c.depth,
    h: c.size[1] * c.depth,
    uv: c.uv,
    loose: FIXED.test(name) ? 0 : 1,
    phase: i * 2.4,
    orbit: 0,
  }));
  // Beyond the print: the same objects again, strung along the way to the
  // hole on a golden-angle spiral, so something always comes past.
  // Every fifth one is a landmark: big, close to the path, gone in a moment.
  const along = 56;
  for (let i = 0; i < along; i += 1) {
    const name = drift[i % drift.length];
    const c = cutouts[name];
    const big = i % 5 === 2;
    const z = 3 + ((JOURNEY - 2.6) * i) / along;
    const angle = i * 2.39996 + 0.7;
    const out = (big ? 0.95 : 0.5) + 0.42 * ((i * 0.618) % 1);
    // Evened out: a tiny planet and a big bust both arrive at a good size.
    const even = (big ? 0.85 : 0.4) / Math.max(c.size[0], c.size[1]) ** 0.75;
    const scale = even * (0.85 + 0.3 * ((i * 0.37) % 1));
    pieces.push({
      name,
      x: px * z + Math.cos(angle) * out,
      y: py * z + Math.sin(angle) * out * 0.8,
      z,
      w: c.size[0] * scale,
      h: c.size[1] * scale,
      uv: c.uv,
      loose: big ? 0.8 : 1.6,
      phase: i * 1.7,
      orbit: 0.018 + 0.24 * (z / JOURNEY) ** 3,
    });
  }
  pieces.sort((a, b) => b.z - a.z);
  return { width, portal: [px, py], pieces };
}

export type Eye = {
  /** Distance travelled. */
  travel: number;
  /** Sideways lean, from the pointer: what gives the room its depth. */
  leanX: number;
  leanY: number;
};

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** How far the view has turned from the print's centre to the way in. */
export const centring = (travel: number) => ease(travel / 1.4);

/**
 * Where a point in space lands on the picture plane, in print units from the
 * middle of the view, and how much it is scaled. The camera moves along the
 * line through the portal, so the portal holds still while all else opens
 * around it. Leaning turns about the print, so the print itself stays put.
 */
export function project(
  scene: Pick<Scene, "portal">,
  eye: Eye,
  x: number,
  y: number,
  z: number,
): { x: number; y: number; scale: number } {
  const scale = 1 / Math.max(z - eye.travel, 1e-3);
  const turn = centring(eye.travel);
  const [px, py] = scene.portal;
  return {
    x: (x - px * eye.travel - eye.leanX) * scale - px * turn + eye.leanX,
    y: (y - py * eye.travel - eye.leanY) * scale - py * turn + eye.leanY,
    scale,
  };
}

/** Where a piece is on its way round the line to the hole at `time`. */
export function orbiting(
  scene: Pick<Scene, "portal">,
  piece: Pick<Piece, "x" | "y" | "z" | "orbit">,
  time: number,
): readonly [number, number] {
  if (!piece.orbit) return [piece.x, piece.y];
  const cx = scene.portal[0] * piece.z;
  const cy = scene.portal[1] * piece.z;
  const c = Math.cos(piece.orbit * time);
  const s = Math.sin(piece.orbit * time);
  const dx = piece.x - cx;
  const dy = piece.y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

/** How far a piece is drawn out towards the hole: 1 until it is close. */
export const stretch = (z: number) =>
  1 + 0.9 * ease((z - (JOURNEY - 4)) / 4) ** 2;

/** How solid a piece is: it fades in from the distance, and out as it passes. */
export function presence(z: number, travel: number): number {
  const ahead = z - travel;
  const near = ease((ahead - 0.1) / 0.28);
  const far = z < 2.9 ? 1 : ease((8.5 - ahead) / 3);
  return near * far;
}

/** Radius of the opening burnt through the print, from the portal. */
export const opening = (travel: number) =>
  travel <= 0.04 ? 0 : 2 * ease((travel - 0.04) / 1.1) ** 1.4;
