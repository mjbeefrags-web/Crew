import { useEffect, useRef } from "react";

/**
 * The live sky over a piece's world, drawn on top of the lensed print:
 * planets on tilted orbits round the hole, a field of drifting stars,
 * shooting stars and meteors falling toward the hole, and a band of
 * dancing light. Plain canvas 2D, capped at 2x pixel density, paused when
 * the tab is hidden, and a single still frame under reduced motion.
 */

type Planet = {
  radius: number;
  size: number;
  speed: number;
  phase: number;
  tilt: number;
  hue: number;
};
type Star = { x: number; y: number; z: number; twinkle: number };
type Meteor = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function WorldSky({ tint = "#fec652" }: { tint?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener("resize", fit);

    const planets: Planet[] = Array.from({ length: 5 }, (_, i) => ({
      radius: 0.2 + i * 0.07,
      size: rand(2, 6) + (i === 3 ? 4 : 0),
      speed: (0.25 / (1 + i * 0.6)) * (i % 2 ? -1 : 1),
      phase: rand(0, Math.PI * 2),
      tilt: rand(0.22, 0.42),
      hue: [42, 280, 330, 190, 20][i],
    }));
    const stars: Star[] = Array.from({ length: 220 }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: rand(0.2, 1),
      twinkle: rand(0, Math.PI * 2),
    }));
    const meteors: Meteor[] = [];

    const draw = (ms: number) => {
      const t = ms / 1000;
      const cx = width / 2;
      const cy = height * (width < 700 ? 0.42 : 0.5);
      const unit = Math.min(width, height);
      context.clearRect(0, 0, width, height);

      // Dancing light: two slow aurora ribbons across the top of the sky.
      for (let band = 0; band < 2; band++) {
        context.beginPath();
        for (let x = 0; x <= width; x += 16) {
          const y =
            height * (0.16 + band * 0.08) +
            Math.sin(x * 0.006 + t * (0.5 + band * 0.3)) * 26 +
            Math.sin(x * 0.013 - t * 0.7) * 12;
          if (x === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.strokeStyle = `hsla(${(t * 12 + band * 120) % 360}, 90%, 65%, 0.14)`;
        context.lineWidth = 34 + band * 18;
        context.filter = "blur(18px)";
        context.stroke();
        context.filter = "none";
      }

      // Stars drift slowly around the hole, nearer ones faster.
      for (const star of stars) {
        const angle = t * 0.02 * star.z;
        const dx = (star.x - 0.5) * width;
        const dy = (star.y - 0.5) * height;
        const x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
        const y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + star.twinkle));
        context.fillStyle = `rgba(255, 246, 230, ${glow * star.z})`;
        context.fillRect(x, y, star.z * 1.8, star.z * 1.8);
      }

      // Planets on tilted ellipses; the far half of each orbit is dimmer
      // and drawn smaller, so they read as going behind the hole.
      for (const planet of planets) {
        const a = planet.phase + t * planet.speed;
        const x = cx + Math.cos(a) * planet.radius * unit * 1.3;
        const y = cy + Math.sin(a) * planet.radius * unit * planet.tilt;
        const near = Math.sin(a) > 0;
        const size = planet.size * (near ? 1.15 : 0.8);
        const light = context.createRadialGradient(
          x - size / 3,
          y - size / 3,
          0,
          x,
          y,
          size,
        );
        light.addColorStop(
          0,
          `hsla(${planet.hue}, 85%, 78%, ${near ? 1 : 0.55})`,
        );
        light.addColorStop(
          1,
          `hsla(${planet.hue}, 70%, 30%, ${near ? 0.9 : 0.4})`,
        );
        context.fillStyle = light;
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.fill();
      }

      // Shooting stars and meteors, bent toward the hole as they fall.
      if (!still && Math.random() < 0.035 && meteors.length < 6) {
        meteors.push({
          x: rand(0, width),
          y: rand(-40, height * 0.3),
          vx: rand(-5, 5),
          vy: rand(3, 6),
          life: 1,
          hue: Math.random() < 0.5 ? 45 : rand(180, 320),
        });
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const meteor = meteors[i];
        const dx = cx - meteor.x;
        const dy = cy - meteor.y;
        const pull = 900 / Math.max(2500, dx * dx + dy * dy);
        meteor.vx += dx * pull * 0.02;
        meteor.vy += dy * pull * 0.02;
        meteor.x += meteor.vx;
        meteor.y += meteor.vy;
        meteor.life -= 0.012;
        const tail = context.createLinearGradient(
          meteor.x,
          meteor.y,
          meteor.x - meteor.vx * 9,
          meteor.y - meteor.vy * 9,
        );
        tail.addColorStop(0, `hsla(${meteor.hue}, 100%, 85%, ${meteor.life})`);
        tail.addColorStop(1, "transparent");
        context.strokeStyle = tail;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(meteor.x, meteor.y);
        context.lineTo(meteor.x - meteor.vx * 9, meteor.y - meteor.vy * 9);
        context.stroke();
        if (meteor.life <= 0 || Math.hypot(dx, dy) < unit * 0.06)
          meteors.splice(i, 1);
      }

      // A faint ring of the piece's tint where the light grazes the hole.
      context.strokeStyle = tint;
      context.globalAlpha = 0.12 + 0.06 * Math.sin(t * 1.4);
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(
        cx,
        cy,
        unit * 0.16,
        unit * 0.16 * 0.32,
        0,
        0,
        Math.PI * 2,
      );
      context.stroke();
      context.globalAlpha = 1;
    };

    let frame = 0;
    const loop = (ms: number) => {
      draw(ms);
      frame = requestAnimationFrame(loop);
    };
    if (still) draw(0);
    else frame = requestAnimationFrame(loop);
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && !still) frame = requestAnimationFrame(loop);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tint]);

  return <canvas ref={ref} className="world-sky" aria-hidden="true" />;
}
