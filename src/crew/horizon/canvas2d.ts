/**
 * The CREW accretion simulation (2D canvas), the phone and no-WebGL
 * renderer. It uses the same physics as the WebGL ray tracer, without the
 * ray tracing: Kepler-paced particles (Ω = √(M/r³)) from the innermost
 * stable orbit (6M) out, the Novikov–Thorne flux profile, and the
 * Schwarzschild redshift g = √(1 − 3M/r) / (1 − Ωλ) with intensity ∝ g⁴
 * and colour following g·T. The shadow is drawn at b = 3√3 M, with its
 * photon ring and a lensed ghost arc of the far side.
 */
import { createStarField } from "./stars";

type Particle = {
  r: number;
  theta: number;
  size: number;
  warmth: number;
  /** Its print's colour, when it came out of one. */
  own?: readonly [number, number, number];
};

const TILT = 0.36;
const SIN_I = Math.sqrt(1 - TILT * TILT);
/** Shadow radius in M (3√3), and the shadow's share of the drawn radius. */
const B_CRIT = 5.196152;
const SHADOW = 0.3;
const R_IN = 6;
const R_PEAK = (49 / 36) * R_IN;
const fluxAt = (r: number) => (1 - Math.sqrt(R_IN / r)) / r ** 3;
const FLUX_PEAK = fluxAt(R_PEAK);

/** Observed light from a disk element: [intensity 0..1+, temperature]. */
function shine(radiusUnits: number, theta: number): [number, number] {
  const r = (radiusUnits / SHADOW) * B_CRIT; // in M
  const flux = Math.max(fluxAt(r) / FLUX_PEAK, 0);
  const omega = r ** -1.5;
  // Photon angular momentum toward us: largest where the gas comes at us.
  // Particles run far → right → near, so the right side approaches.
  const lambda = r * SIN_I * Math.cos(theta);
  const g = Math.sqrt(Math.max(1 - 3 / r, 0.01)) / (1 - omega * lambda);
  return [flux * g ** 4, g * flux ** 0.25];
}

export type Canvas2dHole = {
  draw: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setBackdrop: (image: HTMLCanvasElement | null) => void;
};

export function createCanvasHole(
  ctx: CanvasRenderingContext2D,
  centre: () => readonly [number, number],
  scale: () => number,
  /** The prints' colours, for the hole that ate them. */
  eaten?: readonly string[],
): Canvas2dHole {
  let particles: Particle[] = [];
  let width = 0;
  let height = 0;
  let backdrop: HTMLCanvasElement | null = null;
  const stars = createStarField();

  const seed = (count: number) => {
    particles = Array.from({ length: count }, () => ({
      // From the innermost stable orbit (6M = 1.155 shadow radii) outward.
      r: SHADOW * (R_IN / B_CRIT) * 1.01 + Math.pow(Math.random(), 1.5) * 0.82,
      theta: Math.random() * Math.PI * 2,
      size: 0.8 + Math.random() * 1.7,
      warmth: Math.random(),
    }));
    // A strand per colour, from the inside out, as in the painted disk.
    if (eaten)
      for (const particle of particles) {
        const strand = Math.floor(
          particle.r * 26 + (particle.theta / (Math.PI * 2)) * eaten.length,
        );
        const n = Number.parseInt(
          eaten[(strand * 3) % eaten.length]!.slice(1),
          16,
        );
        particle.own = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
  };

  const stroke = (
    cx: number,
    cy: number,
    radius: number,
    particle: Particle,
    ghost: boolean,
  ) => {
    const [intensity, temperature] = shine(particle.r, particle.theta);
    let alpha = Math.min(1, 0.12 + intensity * 0.75);
    const rx = particle.r * radius;
    const ry = rx * TILT;
    const trail = eaten ? 0.34 : 0.12;
    ctx.lineWidth = particle.size;
    ctx.beginPath();
    if (ghost) {
      alpha *= 0.42;
      ctx.ellipse(
        cx,
        cy - radius * 0.28,
        rx * 1.04,
        ry * 0.85,
        0,
        -particle.theta,
        -(particle.theta - trail),
      );
    } else {
      ctx.ellipse(cx, cy, rx, ry, 0, particle.theta - trail, particle.theta);
    }
    // Observed temperature: ember, CREW yellow (#fec652), white-hot.
    const heat = Math.min(1, Math.max(0, (temperature - 0.35) / 1.0));
    const g = Math.round(110 + particle.warmth * 30 + heat * 110);
    const b = Math.round(40 + particle.warmth * 18 + heat * 170);
    const { own } = particle;
    // Only the hottest goes pale.
    const pale = Math.max(0, heat - 0.75) * 2;
    ctx.strokeStyle = own
      ? `rgba(${own.map((c) => Math.round(c + (255 - c) * pale)).join(", ")}, ${alpha.toFixed(3)})`
      : `rgba(255, ${Math.min(g, 236)}, ${Math.min(b, 210)}, ${alpha.toFixed(3)})`;
    ctx.stroke();
  };

  return {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      stars.resize(width, height);
      if (!particles.length) seed((width < 520 ? 170 : 260) * (eaten ? 3 : 1));
    },
    setBackdrop(image) {
      backdrop = image;
    },
    draw(dt) {
      if (!width) return;
      const [fx, fy] = centre();
      const cx = fx * width;
      const cy = fy * height;
      const radius = scale();
      const shadowR = radius * SHADOW;
      ctx.lineCap = "round";
      if (backdrop) ctx.drawImage(backdrop, 0, 0, width, height);
      else {
        ctx.fillStyle = "#0b0812";
        ctx.fillRect(0, 0, width, height);
      }
      stars.draw(ctx, dt, cx, cy, shadowR);
      const glow = ctx.createRadialGradient(
        cx,
        cy,
        shadowR,
        cx,
        cy,
        radius * 1.3,
      );
      const lit = eaten ? "240, 55, 170" : "254, 198, 82";
      const faint = eaten ? "160, 70, 247" : "255, 120, 60";
      glow.addColorStop(0, `rgba(${lit}, 0.22)`);
      glow.addColorStop(0.55, `rgba(${faint}, 0.07)`);
      glow.addColorStop(1, `rgba(${faint}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.3, 0, Math.PI * 2);
      ctx.fill();

      for (const particle of particles) {
        particle.theta += 0.34 * Math.pow(particle.r, -1.5) * dt;
        if (Math.sin(particle.theta) < 0) {
          stroke(cx, cy, radius, particle, false);
          if (particle.r < 0.9) stroke(cx, cy, radius, particle, true);
        }
      }
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(254, 198, 82, 0.3)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 236, 190, 0.9)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR + 1.5, 0, Math.PI * 2);
      ctx.stroke();
      for (const particle of particles) {
        if (Math.sin(particle.theta) >= 0)
          stroke(cx, cy, radius, particle, false);
      }
    },
  };
}
