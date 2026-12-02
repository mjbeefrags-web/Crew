import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/motion";
import { useStaticFallback } from "../lib/useStaticFallback";

/** ... */

export function AstroWorldBackground() {
  // Cheap global atmosphere must stay cheap: no per-frame canvas on reduced
  // motion or low-end / mobile devices.
  const staticFallback = useStaticFallback();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<ImageBitmap | null>(null);
  const dprRef = useRef(1);
  const sizeRef = useRef(0);
  const paintingRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const root = document.documentElement;
    const living = root.dataset.xpLiving === "on";
    if (!living || !canvasRef.current) return undefined;

    let keep = true;
    let raf = 0;

    const mode = root.dataset.xpLivingWeight ?? "medium";
    const heavy = mode === "low" || mode === "medium" ? false : mode === "high";

    const initTexture = async () => {
      if (!canvasRef.current || !keep) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d", {
        alpha: true,
        willReadFrequently: false,
      });
      if (!ctx) return;

      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio ?? 1);
      dprRef.current = dpr;
      sizeRef.current = Math.max(w, h);
      canvas.width = Math.min(3000, Math.round(w * dpr));
      canvas.height = Math.min(3000, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      // One small offline canvas as a soft nebula/base texture. Cheaper than a
      // big gradient repainted per frame, and it gives the field some depth.
      const base = document.createElement("canvas");
      base.width = 256;
      base.height = 256;
      const bctx = base.getContext("2d");
      if (bctx) {
        const g = bctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        g.addColorStop(0, "rgba(201,239,104,0.55)");
        g.addColorStop(0.35, "rgba(199,217,120,0.18)");
        g.addColorStop(0.7, "rgba(226,222,200,0.05)");
        g.addColorStop(1, "rgba(8,6,12,0)");
        bctx.fillStyle = g;
        bctx.fillRect(0, 0, 256, 256);
        bctx.globalCompositeOperation = "overlay";
        bctx.fillStyle = "rgba(11,9,14,0.25)";
        bctx.fillRect(0, 0, 256, 256);
      }

      const bitmap = await createImageBitmap(base);
      textureRef.current = bitmap;

      // Stars - one rapid pass, stored in the pixel buffer. A real astro field
      // is mostly fine points of light, not glowing blobs, which is why this is
      // the cheaper path here.
      const stars = Math.min(900, 220 + Math.round((w * h) / 14000));
      for (let i = 0; i < stars; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const r = Math.round(0.4 + Math.random() * 1.4);
        const bright = 150 + Math.round(Math.random() * 90);
        ctx.fillStyle = `rgba(${bright},${bright + 4},${bright - 34},${0.7 + Math.random() * 0.3})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // A few warmer stars to read as distant suns rather than noise.
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const r = Math.round(1 + Math.random() * 1.6);
        ctx.fillStyle = `rgba(250,228,180,${0.55 + Math.random() * 0.35})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Occasional faint streaks for depth, drawn as short lines.
      for (let i = 0; i < 22; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        const len = 6 + Math.round(Math.random() * 18);
        const a = Math.random() * Math.PI * 2;
        const bx = Math.round(Math.cos(a) * len);
        const by = Math.round(Math.sin(a) * len);
        ctx.strokeStyle = `rgba(220,210,180,${0.15 + Math.random() * 0.18})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + bx, y + by);
        ctx.stroke();
      }
    };

    const paint = () => {
      if (!canvasRef.current || !keep) return;
      paintingRef.current = true;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d", {
        alpha: true,
        willReadFrequently: false,
      });
      if (!ctx) {
        paintingRef.current = false;
        return;
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = dprRef.current;
      void dpr;

      const baseW = canvas.width;
      const baseH = canvas.height;
      const scaleX = baseW / w;
      const scaleY = baseH / h;

      ctx.clearRect(0, 0, baseW, baseH);

      // Soft base nebula.
      const bx = (w / 2) * scaleX;
      const by = (h / 2) * scaleY;
      const base = textureRef.current;
      if (base) {
        ctx.globalAlpha = 0.35 + Math.sin(performance.now() / 4200) * 0.05;
        ctx.drawImage(base, 0, 0, baseW, baseH);
        ctx.globalAlpha = 1;
      }

      // A couple of slow horizontal moons / pale worlds that drift with the
      // page, each on its own long hang. The values are CSS-driven where they
      // can be, but here we paint the two saturated pinks as canvas so they
      // share one blend and one paint.
      const now = performance.now();
      const breath = (Math.sin(now / 6.6) + 1) / 2;
      const drift = parseFloat(root?.dataset?.xpProgress ?? "0") ?? 0;

      const moonA = {
        x: w * 0.72 * scaleX + drift * -18 * scaleX,
        y: h * 0.3 * scaleY - Math.abs(drift - 0.5) * 60 * scaleY,
        r: Math.min(64, Math.round(38 + 14 * breath)),
        cx: Math.round(bx - w * 0.08 * scaleX),
        cy: Math.round(by - h * 0.02 * scaleY),
        color: "rgba(104,239,201,0.35)",
      };
      const moonB = {
        x: w * 0.22 * scaleX - drift * 14 * scaleX,
        y: h * 0.72 * scaleY + Math.abs(drift - 0.3) * 50 * scaleY,
        r: Math.min(52, Math.round(28 + 12 * (1 - breath))),
        cx: Math.round(bx + w * 0.06 * scaleX),
        cy: Math.round(by + h * 0.04 * scaleY),
        color: "rgba(210,140,150,0.28)",
      };

      for (const m of [moonA, moonB]) {
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
        g.addColorStop(0, m.color);
        g.addColorStop(0.6, "rgba(20,15,24,0.15)");
        g.addColorStop(1, "rgba(8,6,12,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // A soft ring around each pale world for the "solar system" feel.
        ctx.strokeStyle = `rgba(220,213,200,${0.07 + Math.random() * 0.04})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 1.45, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tiny sprite stars overlay so the stars feel like they have lift and
      // rotation with the scroll, not pasted on.
      const spriteCount = 18;
      for (let i = 0; i < spriteCount; i++) {
        const baseX = (i / spriteCount) * baseW + drift * -40 * scaleX;
        const baseY = Math.round(
          (0.25 + 0.5 * Math.sin(i * 2.13 + drift * 4)) * baseH,
        );
        const x = baseX;
        const y = baseY;
        const r = 1 + Math.round(Math.sin(now / 700 + i) * 0.6);
        ctx.fillStyle = `rgba(238,231,180,${0.35 + Math.sin(now / 900 + i * 2) * 0.15})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      paintingRef.current = false;
    };

    if (heavy) {
      // Lower tier: paint once on scroll bursts, not every animation frame.
      const onScroll = () => {
        paint();
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      raf = window.setInterval(paint, 220);
      paint();
      return () => {
        window.removeEventListener("scroll", onScroll);
        window.clearInterval(raf);
      };
    }

    // Higher tier: paint per frame for smooth drift. Still only what we need:
    // stars and two moons, nothing ray-traced. A modern desktop spends a few ms
    // here and the page stays interactive.
    const loop = () => {
      if (!keep) return;
      paint();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => {
      const t = textureRef.current;
      textureRef.current = null;
      t?.close();
      initTexture();
    };

    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      keep = false;
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(raf);
      const t = textureRef.current;
      textureRef.current = null;
      t?.close();
    };
  }, []);

  if (staticFallback) {
    return <span className="astro-field-static" aria-hidden="true" />;
  }

  return (
    <canvas
      ref={canvasRef}
      className="astro-field"
      aria-hidden="true"
      style={{ transform: "translate3d(0,0,0)" }}
    />
  );
}
