/**
 * The original CREW accretion simulation (2D canvas), kept as the phone and
 * no-WebGL renderer: Kepler-paced particles (ω ∝ r^-1.5), a brighter
 * approaching side, a black shadow and photon ring, a lensed ghost arc of
 * the far side, a ±3% breath. Recoloured to the disk light of the new
 * identity; the physics are unchanged.
 */
type Particle = { r: number; theta: number; size: number; warmth: number };

const TILT = 0.36;

export type Canvas2dHole = {
  draw: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setBackdrop: (image: HTMLCanvasElement | null) => void;
};

export function createCanvasHole(
  ctx: CanvasRenderingContext2D,
  centre: () => readonly [number, number],
  scale: () => number,
): Canvas2dHole {
  let particles: Particle[] = [];
  let width = 0;
  let height = 0;
  let time = 0;
  let backdrop: HTMLCanvasElement | null = null;

  const seed = (count: number) => {
    particles = Array.from({ length: count }, () => ({
      r: 0.36 + Math.pow(Math.random(), 1.5) * 0.82,
      theta: Math.random() * Math.PI * 2,
      size: 0.8 + Math.random() * 1.7,
      warmth: Math.random(),
    }));
  };

  const stroke = (
    cx: number,
    cy: number,
    radius: number,
    particle: Particle,
    ghost: boolean,
  ) => {
    const cos = Math.cos(particle.theta);
    const doppler = -cos * 0.5 + 0.5;
    let alpha = 0.45 + doppler * 0.55;
    const rx = particle.r * radius;
    const ry = rx * TILT;
    const trail = 0.12;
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
    // White-hot to CREW yellow (#fec652) to ember.
    const g = Math.round(150 + particle.warmth * 48 + doppler * 50);
    const b = Math.round(60 + particle.warmth * 22 + doppler * 120);
    ctx.strokeStyle = `rgba(255, ${Math.min(g, 236)}, ${Math.min(b, 210)}, ${alpha.toFixed(3)})`;
    ctx.stroke();
  };

  return {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      if (!particles.length) seed(width < 520 ? 170 : 260);
    },
    setBackdrop(image) {
      backdrop = image;
    },
    draw(dt) {
      if (!width) return;
      time += dt;
      const [fx, fy] = centre();
      const cx = fx * width;
      const cy = fy * height;
      const radius = scale() * (1 + 0.03 * Math.sin(time * 0.9));
      const shadowR = radius * 0.3;
      ctx.lineCap = "round";
      if (backdrop) ctx.drawImage(backdrop, 0, 0, width, height);
      else {
        ctx.fillStyle = "#0b0812";
        ctx.fillRect(0, 0, width, height);
      }
      const glow = ctx.createRadialGradient(cx, cy, shadowR, cx, cy, radius * 1.3);
      glow.addColorStop(0, "rgba(254, 198, 82, 0.22)");
      glow.addColorStop(0.55, "rgba(255, 120, 60, 0.07)");
      glow.addColorStop(1, "rgba(255, 120, 60, 0)");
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
