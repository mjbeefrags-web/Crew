import { useEffect, useRef } from "react";
import { getSceneBudget, startAmbientLoop } from "../lib/graphicsBudget";

/**
 * A real accretion-disk simulation in 2D canvas (no WebGL, no new deps).
 *
 * Particles orbit on Kepler-paced angular velocities (omega ∝ r^-1.5, so
 * the inner disk visibly races the outer), with a brighter approaching
 * side (Doppler-style), a black shadow ringed by its photon ring, the
 * disk's front half drawn over the shadow, and a faint lensed ghost arc
 * mirrored behind it. It pauses off-screen, renders one still frame for
 * reduced motion, caps device-pixel ratio, and disposes cleanly.
 * Decorative only — the plates and labels around it carry the meaning.
 */

type Particle = {
  /** Orbit radius as a fraction of the disk's outer radius. */
  r: number;
  theta: number;
  /** Visual size in CSS pixels. */
  size: number;
  /** 0..1 colour warmth along the white → amber ramp. */
  warmth: number;
};

type Star = { x: number; y: number; size: number; alpha: number };

const TILT = 0.42; // vertical squash of the disk plane
const SHADOW = 0.3; // shadow radius as a fraction of disk radius

export function BlackHoleCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let particles: Particle[] = [];
    let stars: Star[] = [];
    let width = 0;
    let height = 0;
    let lastDraw = performance.now();
    // Simulation clock (accumulates only while animating) so still/reduced
    // frames are pixel-identical no matter when they are redrawn.
    let simTime = 0;
    // Gradients are rebuilt only when the geometry actually changes
    // (resize / pulse crossing a whole pixel). Creating two radial
    // gradients per frame at 30fps was pure waste — same pixels, less work.
    let cachedKey = "";
    let cachedGlow: CanvasGradient | null = null;
    let cachedBand: CanvasGradient | null = null;

    const seed = (count: number) => {
      particles = Array.from({ length: count }, () => {
        const r = 0.36 + Math.pow(Math.random(), 1.5) * 0.82;
        return {
          r,
          theta: Math.random() * Math.PI * 2,
          size: 0.9 + Math.random() * 1.9,
          warmth: Math.random(),
        };
      });
      stars = Array.from({ length: 80 }, () => ({
        x: Math.random(),
        y: Math.random(),
        size: 0.6 + Math.random() * 1.1,
        alpha: 0.25 + Math.random() * 0.55,
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!particles.length) seed(width < 480 ? 180 : 260);
      if (!getSceneBudget("ambient").animate) draw(0);
    };

    const drawParticle = (
      cx: number,
      cy: number,
      radius: number,
      particle: Particle,
      ghost: boolean,
    ) => {
      const cos = Math.cos(particle.theta);
      // Approaching side (left, cos < 0) burns brighter and whiter.
      const doppler = -cos * 0.5 + 0.5;
      let alpha = 0.5 + doppler * 0.5;
      const rx = particle.r * radius;
      const ry = rx * TILT;
      const trail = 0.1; // radians of streak behind each particle
      ctx.lineCap = "round";
      ctx.lineWidth = particle.size;
      if (ghost) {
        // Lensed image of the far side, bent over the top of the shadow.
        alpha *= 0.45;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy - radius * 0.3,
          rx * 1.04,
          ry * 0.85,
          0,
          -particle.theta,
          -(particle.theta - trail),
        );
      } else {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, particle.theta - trail, particle.theta);
      }
      const warmth = particle.warmth;
      const green = Math.round(150 + warmth * 70 + doppler * 45);
      const blue = Math.round(70 + warmth * 90 + doppler * 60);
      ctx.strokeStyle = `rgba(255, ${green}, ${blue}, ${alpha.toFixed(3)})`;
      ctx.stroke();
    };

    const draw = (dt: number) => {
      if (!width) return;
      simTime += dt;
      const cx = width / 2;
      const cy = height / 2;
      // The disk breathes: a slow ±3% pulse on top of the orbit flow.
      const pulse = 1 + 0.03 * Math.sin(simTime * 0.9);
      const radius = Math.min(width, height) * 0.46 * pulse;
      const shadowR = radius * SHADOW;

      ctx.clearRect(0, 0, width, height);

      // Starfield.
      ctx.fillStyle = "#ffffff";
      for (const star of stars) {
        ctx.globalAlpha = star.alpha;
        ctx.fillRect(star.x * width, star.y * height, star.size, star.size);
      }
      ctx.globalAlpha = 1;

      // Disk glow + disk body gradients, cached per geometry (see above).
      const gradientKey = `${Math.round(cx)}:${Math.round(cy)}:${Math.round(
        radius,
      )}`;
      if (gradientKey !== cachedKey || !cachedGlow || !cachedBand) {
        cachedKey = gradientKey;
        cachedGlow = ctx.createRadialGradient(
          cx,
          cy,
          shadowR * 0.8,
          cx,
          cy,
          radius * 1.3,
        );
        cachedGlow.addColorStop(0, "rgba(255, 150, 70, 0.20)");
        cachedGlow.addColorStop(0.55, "rgba(255, 90, 60, 0.08)");
        cachedGlow.addColorStop(1, "rgba(255, 90, 60, 0)");
        cachedBand = ctx.createRadialGradient(
          0,
          0,
          shadowR * 0.95,
          0,
          0,
          radius,
        );
        cachedBand.addColorStop(0, "rgba(255, 196, 120, 0.5)");
        cachedBand.addColorStop(0.55, "rgba(255, 128, 64, 0.28)");
        cachedBand.addColorStop(1, "rgba(255, 110, 60, 0)");
      }
      const glow = cachedGlow;
      const bandGradient = cachedBand;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Disk body: a filled inclined band, back half first (it passes
      // behind the shadow), front half redrawn over it below.
      const drawBandHalf = (start: number, end: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, TILT);
        ctx.fillStyle = bandGradient;
        ctx.beginPath();
        ctx.arc(0, 0, radius, start, end);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawBandHalf(Math.PI, Math.PI * 2);

      // Advance + back half (behind the shadow), with lensed ghosts.
      for (const particle of particles) {
        const omega = 0.34 * Math.pow(particle.r, -1.5);
        particle.theta += omega * dt;
        if (Math.sin(particle.theta) < 0) {
          drawParticle(cx, cy, radius, particle, false);
          if (particle.r < 0.9) drawParticle(cx, cy, radius, particle, true);
        }
      }

      // Shadow + photon ring.
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 205, 140, 0.28)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 226, 170, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, shadowR + 1.5, 0, Math.PI * 2);
      ctx.stroke();

      // Front half of the band crosses in front of the shadow.
      drawBandHalf(0, Math.PI);

      // Front particles.
      for (const particle of particles) {
        if (Math.sin(particle.theta) >= 0) {
          drawParticle(cx, cy, radius, particle, false);
        }
      }
    };

    // The shared ambient loop owns fps capping (budget: 20fps balanced /
    // 30fps full), off-screen pausing, tab-hidden pausing and the single
    // still frame — this canvas just paints the physics.
    const drawFrame = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastDraw) / 1000));
      lastDraw = now;
      draw(dt);
    };

    resize();
    const stopLoop = startAmbientLoop(drawFrame, {
      element: canvas,
      fps: 30,
      scene: "ambient",
    });
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      particles = [];
      stars = [];
    };
  }, []);

  return <canvas ref={ref} className="v2-hole-canvas" aria-hidden="true" />;
}
