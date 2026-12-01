import {
  completeGraphPairs,
  flowerOfLife,
  fruitOfLife,
  nestedSquares,
  sriYantra,
} from "../lib/sacredGeometry";

/**
 * The geometry drawn at every doorway.
 *
 * Layers, outermost first, each a real construction:
 * - the 19 circles of the Flower of Life (hexagonal lattice, radius = spacing);
 * - the 7-circle Seed of Life inside it;
 * - Metatron's Cube, the complete graph on the 13 Fruit-of-Life centres;
 * - the nine triangles of the Sri Yantra (shape approximation — the
 *   concurrency-exact figure is a modern research result, not this);
 * - four squares rotating by 45°, the two-dimensional "rotating cube" frame.
 *
 * `pathLength={1}` lets the stylesheet draw every element on with a single
 * dash-offset animation regardless of its true length.
 */
export function SacredSigil({
  variant = "curtain",
}: {
  variant?: "curtain" | "iris";
}) {
  const flower = flowerOfLife(2);
  const seed = flowerOfLife(1);
  const metatron = fruitOfLife();
  const pairs = completeGraphPairs(metatron.length);
  const yantra = sriYantra();
  const squares = nestedSquares(4);

  return (
    <svg
      className={`sacred-sigil sacred-sigil--${variant}`}
      viewBox="-3.4 -3.4 6.8 6.8"
      aria-hidden="true"
      focusable="false"
    >
      <g className="sigil-layer sigil-flower">
        {flower.map(([x, y], index) => (
          <circle key={`flower-${index}`} cx={x} cy={y} r={1} pathLength={1} />
        ))}
      </g>
      <g className="sigil-layer sigil-seed">
        {seed.map(([x, y], index) => (
          <circle key={`seed-${index}`} cx={x} cy={y} r={1} pathLength={1} />
        ))}
      </g>
      <g className="sigil-layer sigil-metatron">
        {pairs.map(([a, b], index) => (
          <line
            key={`metatron-${index}`}
            x1={metatron[a][0]}
            y1={metatron[a][1]}
            x2={metatron[b][0]}
            y2={metatron[b][1]}
            pathLength={1}
          />
        ))}
      </g>
      <g className="sigil-layer sigil-yantra">
        {yantra.map((triangle, index) => (
          <polygon
            key={`yantra-${index}`}
            points={triangle.map(([x, y]) => `${x},${y}`).join(" ")}
            pathLength={1}
          />
        ))}
      </g>
      <g className="sigil-layer sigil-squares">
        {squares.map((square, index) => (
          <polygon
            key={`square-${index}`}
            points={square.map(([x, y]) => `${x},${y}`).join(" ")}
            pathLength={1}
          />
        ))}
      </g>
    </svg>
  );
}
