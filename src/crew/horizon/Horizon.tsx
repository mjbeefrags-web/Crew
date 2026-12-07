import { useEffect, useRef } from "react";
import { getSceneBudget, startAmbientLoop } from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { createCanvasHole } from "./canvas2d";
import { paintBackdrop, type Backdrop } from "./texture";
import {
  createGl,
  disposeGl,
  drawGl,
  uploadBackdrop,
  type GlState,
  type HoleColours,
} from "./webgl";

type Placement = {
  /** Hole centre as fractions of the canvas, for wide and narrow layouts. */
  wide: readonly [number, number];
  narrow: readonly [number, number];
  /** Disk size as a fraction of the canvas's shorter side. */
  size: number;
};

const DEFAULT_COLOURS: HoleColours = {
  hot: [1.0, 0.84, 0.5],
  warm: [0.92, 0.36, 0.14],
};

function hex(value: string): [number, number, number] {
  const n = Number.parseInt(value.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function coloursFor(tint?: string): HoleColours {
  if (!tint) return DEFAULT_COLOURS;
  const [r, g, b] = hex(tint);
  return {
    hot: [r * 0.6 + 0.4, g * 0.6 + 0.4, b * 0.6 + 0.4],
    warm: [r * 0.75, g * 0.55, b * 0.6],
  };
}

function canUseWebGl(width: number) {
  if (typeof window === "undefined") return false;
  return (
    width >= 900 &&
    window.matchMedia("(pointer: fine)").matches &&
    !prefersReducedMotion()
  );
}

/**
 * The black hole. Desktop with a fine pointer gets the lensing shader; phones,
 * coarse pointers and machines without WebGL get the 2D simulation; reduced
 * motion or the "still" graphics budget get one frame. Purely decorative:
 * the surrounding page carries every word and link.
 */
export function Horizon({
  backdrop,
  placement,
  tint,
  className = "",
  pointer = false,
}: {
  backdrop: Backdrop;
  placement: Placement;
  tint?: string;
  className?: string;
  pointer?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const backdropKey = backdrop.kind === "mark" ? "mark" : backdrop.src;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    const colours = coloursFor(tint);
    const wide = () => canvas.clientWidth >= 760;
    const centre = () => (wide() ? placement.wide : placement.narrow);
    let disposed = false;
    let stopLoop: (() => void) | null = null;
    let paintTimer = 0;
    let lastNow = performance.now();
    let time = 0;
    let pointerX = 0;
    let pointerY = 0;
    let easedX = 0;
    let easedY = 0;

    const animate = () => getSceneBudget("ambient").animate;
    const ratio = () =>
      Math.min(window.devicePixelRatio || 1, getSceneBudget("ambient").maxPixelRatio);

    // ---------- WebGL path ----------
    let gl: GlState | null = canUseWebGl(rect.width) ? createGl(canvas) : null;
    let lost = false;

    if (gl) {
      canvas.dataset.mode = "webgl";
      const sizeGl = () => {
        const r = ratio();
        canvas.width = Math.max(2, Math.round(canvas.clientWidth * r));
        canvas.height = Math.max(2, Math.round(canvas.clientHeight * r));
      };
      const repaint = async () => {
        if (!gl || lost) return;
        const texture = await paintBackdrop(
          canvas.width,
          canvas.height,
          centre(),
          backdrop,
          backdrop.kind === "mark" ? 0.5 : 0.95,
        );
        if (!disposed && gl && !lost) {
          uploadBackdrop(gl, texture);
          frame(performance.now(), true);
        }
      };
      const frame = (now: number, force = false) => {
        if (!gl || lost) return;
        const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;
        if (animate() || force) time += animate() ? dt : 0;
        easedX += (pointerX - easedX) * 0.06;
        easedY += (pointerY - easedY) * 0.06;
        const [cx, cy] = centre();
        const short = Math.min(canvas.width, canvas.height);
        drawGl(gl, {
          width: canvas.width,
          height: canvas.height,
          centre: [cx + easedX * 0.025, cy + easedY * 0.03],
          radius: short * placement.size * 0.17 * (1 + 0.03 * Math.sin(time * 0.9)),
          time,
          tilt: 0.2,
          colours,
        });
      };
      sizeGl();
      void repaint();
      stopLoop = startAmbientLoop((now) => frame(now), {
        element: canvas,
        fps: 30,
        scene: "ambient",
      });
      const onResize = () => {
        window.clearTimeout(paintTimer);
        paintTimer = window.setTimeout(() => {
          sizeGl();
          void repaint();
        }, 160);
      };
      const observer = new ResizeObserver(onResize);
      observer.observe(canvas);
      const onMove = (event: PointerEvent) => {
        pointerX = event.clientX / window.innerWidth - 0.5;
        pointerY = event.clientY / window.innerHeight - 0.5;
      };
      if (pointer) window.addEventListener("pointermove", onMove, { passive: true });
      const onLost = (event: Event) => {
        event.preventDefault();
        lost = true;
      };
      const onRestored = () => {
        lost = false;
        gl = createGl(canvas);
        if (gl) {
          sizeGl();
          void repaint();
        }
      };
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      return () => {
        disposed = true;
        stopLoop?.();
        observer.disconnect();
        window.clearTimeout(paintTimer);
        window.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("webglcontextlost", onLost);
        canvas.removeEventListener("webglcontextrestored", onRestored);
        disposeGl(gl);
        gl = null;
      };
    }

    // ---------- 2D path ----------
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    canvas.dataset.mode = animate() ? "canvas" : "still";
    const hole = createCanvasHole(
      ctx,
      centre,
      () => Math.min(canvas.clientWidth, canvas.clientHeight) * placement.size * 0.5,
    );
    const size2d = () => {
      const r = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(2, Math.round(width * r));
      canvas.height = Math.max(2, Math.round(height * r));
      ctx.setTransform(r, 0, 0, r, 0, 0);
      hole.resize(width, height);
    };
    const repaint2d = async () => {
      const image = await paintBackdrop(
        canvas.clientWidth,
        canvas.clientHeight,
        centre(),
        backdrop,
        backdrop.kind === "mark" ? 0.32 : 0.85,
      );
      if (disposed) return;
      hole.setBackdrop(image);
      hole.draw(0);
    };
    size2d();
    hole.draw(0);
    void repaint2d();
    stopLoop = startAmbientLoop(
      (now) => {
        const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;
        hole.draw(dt);
      },
      { element: canvas, fps: 30, scene: "ambient" },
    );
    const observer = new ResizeObserver(() => {
      window.clearTimeout(paintTimer);
      paintTimer = window.setTimeout(() => {
        size2d();
        void repaint2d();
      }, 160);
    });
    observer.observe(canvas);
    return () => {
      disposed = true;
      stopLoop?.();
      observer.disconnect();
      window.clearTimeout(paintTimer);
    };
    // The placement object is static per call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdropKey, tint, pointer]);

  return <canvas ref={ref} className={`horizon ${className}`} aria-hidden="true" />;
}
