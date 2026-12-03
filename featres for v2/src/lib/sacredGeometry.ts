/**
 * Sacred geometry, constructed rather than traced.
 *
 * Two halves:
 *
 * 1. Polychora — the three regular 4-polytopes small enough to draw every
 *    frame: the tesseract {4,3,3} (8-cell), its dual the 16-cell {3,3,4}, and
 *    the self-dual 24-cell {3,4,3}. Vertices, edges, 4D rotations and the
 *    perspective division are all real; nothing here is a faked 3D spin.
 *
 * 2. Plane figures — the Flower of Life / Fruit of Life lattice (equal
 *    circles on a hexagonal grid), Metatron's Cube (the complete graph on the
 *    13 Fruit-of-Life centres), and the nine triangles of the Sri Yantra
 *    (four upward, five downward, bases as chords of the enclosing circle).
 *
 * The Sri Yantra has a genuine construction problem — the classical figure
 * requires 18 triple-intersections to be concurrent, and exact straightedge
 * solutions are a modern research result (Chiodo, 2021). What is drawn here is
 * the traditional shape with inscribed bases, not the concurrency-exact
 * figure, and it is labelled as an approximation wherever it is shown.
 */

export type Vec4 = [number, number, number, number];
export type Vec2 = [number, number];

export type Polychoron = {
  id: "8-cell" | "16-cell" | "24-cell";
  /** Schläfli symbol, for the record. */
  schlafli: string;
  vertices: Vec4[];
  edges: Array<[number, number]>;
};

const squaredDistance = (a: Vec4, b: Vec4): number =>
  (a[0] - b[0]) ** 2 +
  (a[1] - b[1]) ** 2 +
  (a[2] - b[2]) ** 2 +
  (a[3] - b[3]) ** 2;

/** {4,3,3}: sixteen vertices at all sign combinations of (±1, ±1, ±1, ±1). */
function tesseract(): Polychoron {
  const vertices: Vec4[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        for (const w of [-1, 1]) vertices.push([x, y, z, w]);
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < vertices.length; a += 1)
    for (let b = a + 1; b < vertices.length; b += 1) {
      // Every vertex is joined to the four that differ in exactly one axis.
      if (Math.abs(squaredDistance(vertices[a], vertices[b]) - 4) < 1e-9)
        edges.push([a, b]);
    }
  return { id: "8-cell", schlafli: "{4,3,3}", vertices, edges };
}

/** {3,3,4}: eight vertices on the coordinate axes, joined to all but the antipode. */
function crossPolytope(): Polychoron {
  const vertices: Vec4[] = [];
  for (let axis = 0; axis < 4; axis += 1) {
    const positive: Vec4 = [0, 0, 0, 0];
    positive[axis] = 1;
    vertices.push(positive);
    const negative: Vec4 = [0, 0, 0, 0];
    negative[axis] = -1;
    vertices.push(negative);
  }
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < vertices.length; a += 1)
    for (let b = a + 1; b < vertices.length; b += 1)
      if (Math.abs(squaredDistance(vertices[a], vertices[b]) - 2) < 1e-9)
        edges.push([a, b]);
  return { id: "16-cell", schlafli: "{3,3,4}", vertices, edges };
}

/** {3,4,3}: all permutations of (±1, ±1, 0, 0); edges join vertices at distance √2. */
function icositetrachoron(): Polychoron {
  const vertices: Vec4[] = [];
  for (let a = 0; a < 4; a += 1)
    for (let b = a + 1; b < 4; b += 1)
      for (const first of [-1, 1])
        for (const second of [-1, 1]) {
          const vertex: Vec4 = [0, 0, 0, 0];
          vertex[a] = first;
          vertex[b] = second;
          vertices.push(vertex);
        }
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < vertices.length; a += 1)
    for (let b = a + 1; b < vertices.length; b += 1)
      if (Math.abs(squaredDistance(vertices[a], vertices[b]) - 2) < 1e-9)
        edges.push([a, b]);
  return { id: "24-cell", schlafli: "{3,4,3}", vertices, edges };
}

export const POLYCHORA: Record<Polychoron["id"], Polychoron> = {
  "8-cell": tesseract(),
  "16-cell": crossPolytope(),
  "24-cell": icositetrachoron(),
};

/** One rotation of the 4D plane spanned by axes `a` and `b`. */
export type Rotation4D = { a: 0 | 1 | 2 | 3; b: 0 | 1 | 2 | 3; angle: number };

/**
 * Rotate in 4-space. A 4D rotation happens inside a *plane*, not around an
 * axis, so each entry here is one independent rotation; composing two
 * rotations that share no axis is what makes a tesseract look like it folds
 * through itself instead of merely turning.
 */
export function rotate4(vertex: Vec4, rotations: Rotation4D[]): Vec4 {
  const out: Vec4 = [...vertex];
  for (const { a, b, angle } of rotations) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = out[a];
    const y = out[b];
    out[a] = x * cos - y * sin;
    out[b] = x * sin + y * cos;
  }
  return out;
}

/**
 * Perspective projection 4D → 2D. The camera sits on the w axis, so points
 * with a larger w are nearer and grow; that divide is the whole trick behind
 * the "fourth dimension" read of a turning hypercube.
 */
export function project4(
  vertex: Vec4,
  camera = 3.2,
): { x: number; y: number; depth: number } {
  const distance = Math.max(0.2, camera - vertex[3]);
  const scale = camera / distance;
  return { x: vertex[0] * scale, y: vertex[1] * scale, depth: scale };
}

/**
 * Flower of Life centres on a hexagonal lattice: one at the origin plus every
 * point within `rings` steps of it. `rings = 2` is the 19-circle Flower,
 * `rings = 1` the 7-circle Seed.
 */
export function flowerOfLife(rings = 2): Vec2[] {
  const points: Vec2[] = [];
  const sqrt3 = Math.sqrt(3);
  for (let q = -rings; q <= rings; q += 1)
    for (let r = -rings; r <= rings; r += 1) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > rings) continue;
      // Axial hex coordinates → Cartesian, unit spacing between neighbours.
      points.push([q + r / 2, (r * sqrt3) / 2]);
    }
  return points;
}

/**
 * The 13 centres of the Fruit of Life: the origin, six at radius 1, and six
 * more at radius √3 rotated 30°. Metatron's Cube joins every pair.
 */
export function fruitOfLife(): Vec2[] {
  const points: Vec2[] = [[0, 0]];
  for (let index = 0; index < 6; index += 1) {
    const angle = (Math.PI / 3) * index;
    points.push([Math.cos(angle), Math.sin(angle)]);
    const outer = angle + Math.PI / 6;
    points.push([
      Math.sqrt(3) * Math.cos(outer),
      Math.sqrt(3) * Math.sin(outer),
    ]);
  }
  return points;
}

/** Every pair of indices: the K13 line set of Metatron's Cube. */
export function completeGraphPairs(count: number): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  for (let a = 0; a < count; a += 1)
    for (let b = a + 1; b < count; b += 1) pairs.push([a, b]);
  return pairs;
}

/**
 * Horizontal lines of the Sri Yantra, normalised to a unit circle.
 *
 * Measured positions from Kulaichev's survey of the classical figure
 * (57…443 mm on a 490 mm circle), mapped to −1…1. They order the nine
 * triangles but do not by themselves satisfy the concurrency condition.
 */
const SRI_HORIZONTALS = [
  0.116, 0.267, 0.363, 0.412, 0.467, 0.543, 0.627, 0.735, 0.904,
].map((value) => value * 2 - 1);

const chordHalfWidth = (y: number): number => Math.sqrt(Math.max(0, 1 - y * y));

export type Triangle2D = [Vec2, Vec2, Vec2];

/**
 * Nine isosceles triangles — four pointing up, five pointing down — each with
 * its base as a chord of the enclosing circle, nested towards the bindu.
 */
export function sriYantra(): Triangle2D[] {
  const triangles: Triangle2D[] = [];
  const horizontals = SRI_HORIZONTALS;
  for (let index = 0; index < 5; index += 1) {
    const base = horizontals[index];
    const apex = horizontals[horizontals.length - 1 - index];
    const half = chordHalfWidth(base) * (1 - index * 0.06);
    triangles.push([
      [-half, base],
      [half, base],
      [0, apex],
    ]);
  }
  for (let index = 0; index < 4; index += 1) {
    const base = horizontals[horizontals.length - 1 - index];
    const apex = horizontals[index + 1];
    const half = chordHalfWidth(base) * (1 - index * 0.05);
    triangles.push([
      [-half, base],
      [half, base],
      [0, apex],
    ]);
  }
  return triangles;
}

/** Four squares, each rotated 45° from the last: the rotating-cube frame. */
export function nestedSquares(count = 4): Array<Vec2[]> {
  return Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI / 4) * index;
    const radius = 0.9 - index * 0.14;
    return [0, 1, 2, 3].map((corner) => {
      const theta = angle + (Math.PI / 2) * corner + Math.PI / 4;
      return [Math.cos(theta) * radius, Math.sin(theta) * radius] as Vec2;
    });
  });
}
