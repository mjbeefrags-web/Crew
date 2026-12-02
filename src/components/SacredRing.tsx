import { useCallback, useRef } from "react";
import {
  POLYCHORA,
  completeGraphPairs,
  flowerOfLife,
  fruitOfLife,
  project4,
  rotate4,
  type Polychoron,
  type Rotation4D,
} from "../lib/sacredGeometry";
import { PHI } from "../lib/sacredMetrics";
import { prefersReducedMotion } from "../lib/motion";
import { getDeviceTier } from "../lib/deviceTier";

/**
 * A ring of regular 4-polytopes orbiting the CREWWW mark.
 *
 * The maths is real: each shape is a convex regular 4-polytope built from its
 * defining vertex set, rotated inside two independent 4D planes, then divided
 * through by its w coordinate. Nothing is a 3D illusion — the apparent folding
 * is the projection of a genuine 4D rotation.
 *
 * The planets in `BrandMark` are untouched and keep their Kepler periods; this
 * ring sits behind them as a second, slower system, and every radius in it is
 * a power of 1/φ rather than an eyeballed pixel value.
 */

type Shape = {
  polytope: Polychoron;
  /** Orbit speed around the mark, radians per second. */
  orbit: number;
  /** Starting position on the ring, radians. */
  phase: number;
  /** The two independent 4D rotation planes, each with its own speed. */
  planes: Array<{ a: 0 | 1 | 2 | 3; b: 0 | 1 | 2 | 3; speed: number }>;
  /** Drawn size, as a fraction of the canvas. */
  scale: number;
};

const SHAPES: Shape[] = [
  {
    polytope: POLYCHORA["8-cell"],
    orbit: 0.22,
    phase: 0,
    planes: [
      { a: 2, b: 3, speed: 0.62 },
      { a: 0, b: 1, speed: 0.21 },
    ],
    scale: 0.105,
  },
  {
    polytope: POLYCHORA["16-cell"],
    orbit: -0.15,
    phase: (Math.PI * 2) / 3,
    planes: [
      { a: 1, b: 3, speed: -0.44 },
      { a: 0, b: 2, speed: 0.3 },
    ],
    scale: 0.12,
  },
  {
    polytope: POLYCHORA["24-cell"],
    orbit: 0.1,
    phase: (Math.PI * 4) / 3,
    planes: [
      { a: 0, b: 3, speed: 0.28 },
      { a: 1, b: 2, speed: -0.37 },
    ],
    scale: 0.1,
  },
];

const SEED = flowerOfLife(1);
const METATRON_POINTS = fruitOfLife();
const METATRON = completeGraphPairs(METATRON_POINTS.length);

/**
 * Attach the renderer to a canvas. Kept outside the component so the frame
 * loop can start the moment the node exists (a ref callback), independent of
 * effect scheduling.
 */
function startRing(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => undefined;

  const reduceMotion = prefersReducedMotion();
  let frame = 0;
  let width = 176;
  let height = 176;
  let dpr = 1;

  const measure = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(2, Math.round(rect.width) || 176);
    height = Math.max(2, Math.round(rect.height) || 176);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };

  // Read the accent once. `getComputedStyle` per frame forces a style recalc
  // on every tick and is a major source of GPU/CPU contention on small marks.
  let cachedAccent = "";
  const accent = () => {
    if (cachedAccent) return cachedAccent;
    const value = getComputedStyle(canvas).color;
    cachedAccent = value && value !== "rgba(0, 0, 0, 0)" ? value : "#c9ef68";
    return cachedAccent;
  };

  const paint = (seconds: number) => {
    const color = accent();
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    const center = width / 2;
    const ringRadius = Math.min(width, height) / 2 / PHI / 1.35;
    context.lineCap = "round";

    // The sacred base: a ring at 1/φ of the half-box, then the seven circles
    // of the Seed at 1/φ of that ring.
    context.globalAlpha = 0.3;
    context.strokeStyle = color;
    context.lineWidth = 0.8;
    context.beginPath();
    context.arc(center, center, ringRadius, 0, Math.PI * 2);
    context.stroke();

    const seedRadius = ringRadius / PHI;
    context.globalAlpha = 0.16;
    context.beginPath();
    for (const [x, y] of SEED) {
      const cx = center + x * seedRadius;
      const cy = center + y * seedRadius;
      context.moveTo(cx + seedRadius, cy);
      context.arc(cx, cy, seedRadius, 0, Math.PI * 2);
    }
    context.stroke();

    // Metatron's Cube: the complete graph on the 13 Fruit-of-Life centres.
    context.globalAlpha = 0.1;
    context.beginPath();
    for (const [a, b] of METATRON) {
      const from = METATRON_POINTS[a];
      const to = METATRON_POINTS[b];
      const scale = seedRadius * 0.62;
      context.moveTo(center + from[0] * scale, center + from[1] * scale);
      context.lineTo(center + to[0] * scale, center + to[1] * scale);
    }
    context.stroke();

    for (const shape of SHAPES) {
      const angle = shape.phase + seconds * shape.orbit;
      const originX = center + Math.cos(angle) * ringRadius;
      const originY = center + Math.sin(angle) * ringRadius;
      const rotations: Rotation4D[] = shape.planes.map((plane) => ({
        a: plane.a,
        b: plane.b,
        angle: seconds * plane.speed,
      }));

      const projected = shape.polytope.vertices.map((vertex) => {
        const turned = rotate4(vertex, rotations);
        const point = project4(turned, 3.2);
        const scale = Math.min(width, height) * shape.scale;
        return {
          x: originX + point.x * scale,
          y: originY + point.y * scale,
          depth: point.depth,
        };
      });

      context.strokeStyle = color;
      context.lineWidth = 1.05;
      for (const [a, b] of shape.polytope.edges) {
        const from = projected[a];
        const to = projected[b];
        if (!from || !to) continue;
        // Nearer-w points (larger depth) read brighter: the depth cue is the
        // projection's own w, not a painted-on shadow.
        context.globalAlpha = Math.max(
          0.12,
          Math.min(0.78, (from.depth + to.depth) * 0.2),
        );
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  };

  const tick = () => {
    paint(performance.now() / 1000);
    frame = window.requestAnimationFrame(tick);
  };

  measure();
  // If the element has no layout yet (hidden header, first paint), try again
  // on the next frame before settling into the loop.
  if (width < 8) window.requestAnimationFrame(measure);

  // Always paint once synchronously: a background tab never delivers an
  // animation frame, and a blank canvas there reads as a missing feature.
  paint(reduceMotion ? 2.4 : performance.now() / 1000);
  // Reduced-motion and low-end devices keep the single static paint; no
  // perpetual rAF on a 176px logo.
  const low = getDeviceTier() === "low";
  if (!reduceMotion && !low) frame = window.requestAnimationFrame(tick);

  const observer =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          measure();
          if (reduceMotion) paint(2.4);
        })
      : null;
  observer?.observe(canvas);

  const onVisibility = () => {
    if (reduceMotion) return;
    if (document.visibilityState === "hidden") {
      window.cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      frame = window.requestAnimationFrame(tick);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    window.cancelAnimationFrame(frame);
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function SacredRing() {
  const stopRef = useRef<(() => void) | null>(null);
  const attach = useCallback((node: HTMLCanvasElement | null) => {
    stopRef.current?.();
    stopRef.current = node ? startRing(node) : null;
  }, []);

  return (
    <span className="sacred-ring-frame" aria-hidden="true">
      {/* Explicit bitmap size: if layout is not ready, the canvas still has a
          real backing store instead of the 300×150 default. */}
      <canvas ref={attach} className="sacred-ring" width={176} height={176} />
    </span>
  );
}
