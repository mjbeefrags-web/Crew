/**
 * The page change's detail layer (see shell/PageCurtain.tsx): light falling
 * into the black hole that opens under a click, and thrown back out of the
 * ring as the next page arrives. A 2D canvas, drawn only during the change
 * (a few hundred milliseconds), then cleared and idle.
 *
 * What is drawn, each frame:
 * - specks of disk light on spirals: they wind faster the closer they get
 *   (angular speed grows as the radius shrinks, as in a real accretion
 *   flow) and leave streaks along their path;
 * - hot arcs racing round the hole's edge, the accretion disk seen through
 *   the photon ring.
 */

type Speck = {
  angle: number;
  /** Start distance from the hole, as a fraction of the screen diagonal. */
  from: number;
  /** Each speck falls at its own pace (0.75..1.35). */
  pace: number;
  size: number;
  colour: string;
  turn: number;
};

const COLOURS = [
  "255, 244, 222", // starlight
  "254, 198, 82", // disk yellow
  "254, 198, 82",
  "244, 140, 60", // warm
  "224, 96, 30", // ember
  "190, 120, 255", // lensed violet
];

function specks(count: number): Speck[] {
  const list: Speck[] = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      angle: Math.random() * Math.PI * 2,
      from: 0.12 + Math.random() * 0.6,
      pace: 0.75 + Math.random() * 0.6,
      size: 0.6 + Math.random() * 1.8,
      colour: COLOURS[i % COLOURS.length]!,
      turn: 0.9 + Math.random() * 1.4,
    });
  }
  return list;
}

const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export type PullRun = { cancel: () => void; done: Promise<void> };

/**
 * Run one pass of the detail layer on `canvas` for `duration` ms.
 *  - "in": everything falls toward `point` while the hole there grows to
 *    `reach` px (the curtain's swell);
 *  - "out": everything is thrown out of `point` while the hole opens.
 */
export function runPull(
  canvas: HTMLCanvasElement,
  mode: "in" | "out",
  point: { x: number; y: number },
  reach: number,
  duration: number,
): PullRun {
  const ctx = canvas.getContext("2d");
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const ratio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  let frame = 0;
  let finish: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  if (!ctx) {
    finish();
    return { cancel: () => undefined, done };
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const diagonal = Math.hypot(width, height);
  const list = specks(coarse ? 70 : 130);
  const previous = list.map(() => null as null | [number, number]);
  const start = performance.now();
  const spin = mode === "in" ? 1 : -1;

  const draw = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    ctx.clearRect(0, 0, width, height);
    // The hole's edge: where the curtain's dark has reached.
    const edge =
      mode === "in" ? reach * easeIn(t) : reach * easeOut(t) * 0.92 + 40;
    ctx.globalCompositeOperation = "lighter";
    list.forEach((speck, index) => {
      const local = Math.min(1, t * speck.pace);
      // In: from far out down onto the edge. Out: from the edge outward.
      const far = speck.from * diagonal + edge;
      const distance =
        mode === "in"
          ? far + (edge * 0.9 - far) * easeIn(local)
          : edge + speck.from * diagonal * easeOut(local) * 1.2;
      // Winding grows as the radius shrinks (like v_phi ~ r^-1/2).
      const wind =
        speck.turn *
        spin *
        (mode === "in" ? easeIn(local) : easeOut(local)) *
        Math.sqrt(diagonal / Math.max(40, distance));
      const angle = speck.angle + wind;
      const x = point.x + Math.cos(angle) * distance;
      const y = point.y + Math.sin(angle) * distance;
      const before = previous[index];
      previous[index] = [x, y];
      const alpha =
        mode === "in"
          ? Math.min(1, local * 2.4) * (1 - Math.max(0, local - 0.85) / 0.15)
          : 1 - local;
      if (!before || alpha <= 0) return;
      ctx.strokeStyle = `rgba(${speck.colour}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = speck.size * (mode === "in" ? 0.6 + local : 1.6 - local);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(before[0], before[1]);
      ctx.lineTo(x, y);
      ctx.stroke();
    });
    // Hot arcs racing round the edge: the disk seen through the ring.
    if (edge > 6) {
      const arcs = 4;
      for (let i = 0; i < arcs; i += 1) {
        const offset =
          (i / arcs) * Math.PI * 2 +
          spin * (now - start) * 0.012 * (1 + i * 0.2);
        const span = 0.5 + 0.35 * Math.sin(i * 1.7 + t * 6);
        const strength = mode === "in" ? Math.min(1, t * 3) : 1 - t;
        ctx.strokeStyle = `rgba(${COLOURS[1 + (i % 3)]}, ${(0.55 * strength).toFixed(3)})`;
        ctx.lineWidth = 2 + 3 * (1 - i / arcs);
        ctx.beginPath();
        ctx.arc(point.x, point.y, edge + 2 + i * 5, offset, offset + span);
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    if (t < 1) frame = requestAnimationFrame(draw);
    else {
      ctx.clearRect(0, 0, width, height);
      finish();
    }
  };
  // First frame now: the next one may wait while the new page loads.
  draw(start);
  return {
    cancel: () => {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, width, height);
      finish();
    },
    done,
  };
}
