import { useEffect, useRef } from "react";
import type { Product } from "../../domain/product";
import type { Editorial } from "../data/editorial";
import { isSoftwareRenderer } from "../../lib/deviceTier";
import { getSceneBudget } from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { coloursFor } from "./Horizon";
import {
  cameraAt,
  createVoyageGl,
  disposeVoyageGl,
  drawVoyage,
  type VoyageGl,
} from "./voyageGl";
import { holeOnScreen } from "./plunge";
import { VoyagePlate } from "./VoyagePlate";

/**
 * "Fall in": a scroll-driven flight around the black hole (v2).
 *
 * The section is several screens tall; the view stays pinned while you
 * scroll, and scroll position drives a camera along a path that rises over
 * the disk, swings underneath, circles the far side, skims the photon
 * sphere and ends at the horizon (see FLIGHT in voyageGl.ts). The camera eases
 * toward the scroll position over time, so a flick of the wheel glides.
 *
 * - Desktop with a fine pointer and WebGL: the ray-traced view, with
 *   dynamic resolution that steps down if frames run long.
 * - No WebGL, or WebGL drawn in software: a light CSS version (the hole grows as you fall).
 * - Reduced motion: no pinned flight at all, the captions as plain text.
 *
 * Captions are real text in the page, in order; the canvas is decorative.
 *
 * The flight makes four laps, each in a different plane (over the disk,
 * under it, edge on, close and steep), spiralling in, then falls straight
 * through the horizon: the dark fills the screen and opens out onto the
 * rest of the page.
 *
 * At each stop one of the five pieces climbs out of the hole as a shop
 * plate (colour, size, add to cart, view): it starts as a speck at the
 * shadow, swells and drifts out to the right, holds while the caption
 * reads, then is pulled back in, spinning, as the next stop begins.
 * "View" falls into the hole on the way to the piece's page.
 *
 * A rail names the five stops: the one you are at is lit, any of them can
 * be jumped to, and "Skip the flight" lands past the section, so the flight
 * is a choice, never a toll on the way to the rest of the page.
 */

export type VoyagePiece = { editorial: Editorial; product?: Product };

type Caption = { from: number; to: number; title: string; text: string };

const CAPTIONS: readonly Caption[] = [
  {
    from: 0.0,
    to: 0.15,
    title: "Light bends here",
    text: "Its gravity pulls the stars behind it into a ring around the dark.",
  },
  {
    from: 0.17,
    to: 0.33,
    title: "Over the disk",
    text: "Gas circles in a flat disk, its inner edge at half the speed of light. The side rushing toward you burns brightest.",
  },
  {
    from: 0.35,
    to: 0.51,
    title: "Underneath",
    text: "From below, the far side of the disk still shows: gravity bends its light up and over the shadow.",
  },
  {
    from: 0.53,
    to: 0.69,
    title: "Closer in",
    text: "The nearer you hover, the bluer and brighter everything ahead of you becomes.",
  },
  {
    from: 0.71,
    to: 0.86,
    title: "The photon sphere",
    text: "At one and a half times the horizon’s radius, light itself can circle the hole.",
  },
  {
    from: 0.88,
    to: 0.955,
    title: "The event horizon",
    text: "Past this line nothing comes back. Not even light.",
  },
];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Half the view in CSS px: by height on landscape screens, by width on tall
 *  narrow ones, so a phone in portrait sees as much of the hole as a desktop. */
const unitOf = (width: number, height: number) =>
  0.5 * Math.min(height, width * 1.35);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeIn = (x: number) => x * x * x;

/** Where a piece is in its climb out of the hole and back: 0 = inside, 1 = out. */
function emergence(progress: number, caption: Caption) {
  const span = caption.to - caption.from;
  const local = (progress - caption.from) / span;
  if (local <= 0 || local >= 1) return { out: 0, leaving: false };
  if (local < 0.38) return { out: easeOut(local / 0.38), leaving: false };
  if (local > 0.78)
    return { out: 1 - easeIn((local - 0.78) / 0.22), leaving: true };
  return { out: 1, leaving: false };
}

/** 0 → 1 → 0 across a caption's window, with soft shoulders. */
function presence(progress: number, caption: Caption) {
  const edge = 0.035;
  const rise = clamp01((progress - caption.from) / edge);
  const fall = clamp01((caption.to - progress) / edge);
  return Math.min(rise, fall);
}

export function Voyage({ pieces = [] }: { pieces?: readonly VoyagePiece[] }) {
  const section = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liteRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLElement | null>(null);
  const exitRef = useRef<HTMLDivElement | null>(null);
  const captionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pieceRefs = useRef<(HTMLElement | null)[]>([]);
  const railRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  /** Scroll to a point of the flight (0..1); set while the flight is live. */
  const flyTo = useRef<((progress: number) => void) | null>(null);

  useEffect(() => {
    const host = section.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return undefined;
    if (prefersReducedMotion()) {
      host.dataset.mode = "still";
      return undefined;
    }

    // Phones get the same flight, drawn at a lower resolution with longer
    // integration steps; dynamic resolution then tunes it to the device.
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const STEP_SCALE = coarse ? 1.5 : 1;
    const MAX_RATIO = Math.min(window.devicePixelRatio || 1, coarse ? 1 : 1.5);
    // Start sharp on desktop; never fall below MIN_SCALE (below that the
    // photon ring breaks into visible dots).
    const MIN_SCALE = coarse ? 0.5 : 0.65;
    let scale = coarse ? 0.7 : 1;
    // Software WebGL renders this shader at ~1 fps and freezes the page.
    const hardware = !isSoftwareRenderer();
    let gl: VoyageGl | null = hardware ? createVoyageGl(canvas) : null;
    host.dataset.mode = gl ? "webgl" : "lite";
    host.dataset.live = "";

    // Layout, read once per resize, never per frame.
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let wide = vw >= 720;
    let centreY = wide ? 0.5 : 0.56;
    let header = 64;
    let plates: { w: number; h: number }[] = [];
    let top = 0;
    let travel = 1;
    const layout = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      wide = vw >= 720;
      centreY = wide ? 0.5 : 0.56;
      header =
        Number.parseFloat(
          getComputedStyle(host).getPropertyValue("--header"),
        ) || 64;
      plates = pieceRefs.current.map((element) => ({
        w: element?.offsetWidth ?? 0,
        h: element?.offsetHeight ?? 0,
      }));
      top = host.getBoundingClientRect().top + window.scrollY;
      travel = Math.max(1, host.offsetHeight - vh);
      if (gl) {
        const ratio = MAX_RATIO * scale;
        canvas.width = Math.max(2, Math.round(canvas.clientWidth * ratio));
        canvas.height = Math.max(2, Math.round(canvas.clientHeight * ratio));
      }
    };
    layout();

    // Scroll sets the target; what is shown glides toward it.
    let target = 0;
    const measure = () => {
      target = clamp01((window.scrollY - top) / travel);
    };
    measure();
    let shown = target;
    flyTo.current = (progress: number) => {
      layout();
      window.scrollTo({
        top: top + travel * clamp01(progress),
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    };

    const paint = (progress: number) => {
      const [holeX, holeY] = cameraAt(progress).hole;
      const half = unitOf(vw, vh);
      const holeDx = holeX * half;
      const holeDy = (centreY - 0.5) * vh - holeY * half;
      holeOnScreen.x = vw / 2 + holeDx;
      holeOnScreen.y = vh / 2 + holeDy;

      const exit = clamp01((progress - 0.955) / 0.045);
      const exitEl = exitRef.current;
      if (exitEl) {
        exitEl.style.visibility = exit > 0 ? "visible" : "hidden";
        exitEl.style.clipPath = `circle(${(exit * 75).toFixed(2)}vmax at 50% ${(centreY * 100).toFixed(1)}%)`;
      }
      if (headRef.current)
        headRef.current.style.opacity = clamp01(1 - progress * 12).toFixed(3);
      liteRef.current?.style.setProperty("--fall", progress.toFixed(4));

      CAPTIONS.forEach((caption, index) => {
        const element = captionRefs.current[index];
        if (!element) return;
        const amount = presence(progress, caption);
        element.style.opacity = amount.toFixed(3);
        element.style.transform = `translate3d(0, ${((1 - amount) * 14).toFixed(1)}px, 0)`;
        element.style.visibility = amount > 0.001 ? "visible" : "hidden";
      });

      pieceRefs.current.forEach((element, index) => {
        const caption = CAPTIONS[index];
        const size = plates[index];
        if (!element || !caption || !size) return;
        const { out, leaving } = emergence(progress, caption);
        // From the shadow out to its resting place: right of centre on wide
        // screens, just under the header on narrow ones.
        const restX = wide ? vw / 2 - size.w / 2 - Math.max(32, vw * 0.04) : 0;
        const restY = wide ? 0 : header + 12 + size.h / 2 - vh / 2;
        const x = holeDx + (restX - holeDx) * out;
        const y = holeDy + (restY - holeDy) * out;
        const grow = 0.06 + 0.94 * out;
        // Pulled back in with a turn, as if caught by the disk's spin.
        const spin = leaving ? (1 - out) * -38 : (1 - out) * 22;
        element.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) scale(${grow.toFixed(3)}) rotate(${spin.toFixed(1)}deg)`;
        element.style.opacity = clamp01(out * 1.6).toFixed(3);
        element.style.visibility = out > 0.002 ? "visible" : "hidden";
        element.style.pointerEvents = out > 0.9 ? "auto" : "none";
      });

      // The rail lights the stop you are at (current position).
      let at = -1;
      CAPTIONS.forEach((caption, index) => {
        if (progress >= caption.from - 0.01 && progress <= caption.to + 0.01)
          at = index;
      });
      railRefs.current.forEach((link, index) => {
        if (!link) return;
        if (index === at) link.setAttribute("aria-current", "step");
        else link.removeAttribute("aria-current");
      });
    };

    const colours = coloursFor();
    let time = 0;
    let lastNow = performance.now();
    let lastPainted = Number.NaN;
    let sinceDraw = 0;
    let refreshMs = 16.7;
    let drewLast = false;
    let frameMs = 16.7;
    let calm = 0;
    let slow = 0;
    let lastChange = 0;
    let dirty = true;
    let raf = 0;
    let onscreen = false;

    const draw = () => {
      if (!gl || gl.gl.isContextLost()) return;
      drawVoyage(gl, {
        width: canvas.width,
        height: canvas.height,
        unit: unitOf(vw, vh) * (canvas.height / Math.max(1, vh)),
        centreY,
        stepScale: STEP_SCALE,
        camera: cameraAt(shown),
        time,
        // The last stretch falls into the dark.
        fade: clamp01((shown - 0.9) / 0.055) ** 1.5,
        hot: colours.hot,
        warm: colours.warm,
      });
    };

    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      const rawMs = now - lastNow;
      const dt = Math.min(0.1, Math.max(0, rawMs / 1000));
      lastNow = now;
      const budget = getSceneBudget("viewer");
      if (budget.animate) time += dt;

      // Glide: about a sixth of a second to catch up with the wheel.
      shown += (target - shown) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - shown) < 0.00005) shown = target;
      const moving = dirty || Math.abs(shown - lastPainted) > 0.00001;
      if (moving) {
        paint(shown);
        lastPainted = shown;
      }
      if (!gl) {
        dirty = false;
        return;
      }

      // Every frame while the camera moves; when only the disk is turning,
      // every Nth display refresh, N whole, so frames stay evenly spaced (45
      // fps on a 60 Hz screen would alternate 16 and 33 ms gaps and judder);
      // not at all when nothing changes.
      if (rawMs > 0 && rawMs < 50) refreshMs = refreshMs * 0.95 + rawMs * 0.05;
      const every = moving
        ? 1
        : budget.animate
          ? Math.max(1, Math.round(1000 / budget.fps / refreshMs))
          : Number.POSITIVE_INFINITY;
      if (++sinceDraw < every) {
        drewLast = false;
        // Resting: frames aren't back to back, so nothing measures the GPU.
        // Win back sharpness a step at a time; if it is too much, the next
        // flight measures that and steps down again.
        if (scale < 1 && now - lastChange > 3000) {
          scale = Math.min(1, scale * 1.15);
          lastChange = now;
          layout();
          dirty = true;
        }
        return;
      }
      // Dynamic resolution from back-to-back frame times. One long frame
      // (an image decoding, the page settling) says nothing about the GPU:
      // samples are capped, and only a sustained slowdown lowers quality.
      if (drewLast) {
        frameMs = frameMs * 0.9 + Math.min(dt * 1000, 40) * 0.1;
        slow = frameMs > 24 ? slow + 1 : 0;
        if (slow > 20 && scale > MIN_SCALE) {
          scale = Math.max(MIN_SCALE, scale * 0.85);
          frameMs = 16.7;
          slow = 0;
          calm = 0;
          lastChange = now;
          layout();
        } else if (frameMs < 17.5 && scale < 1 && ++calm > 90) {
          scale = Math.min(1, scale * 1.08);
          calm = 0;
          lastChange = now;
          layout();
        }
      }
      draw();
      sinceDraw = 0;
      drewLast = true;
      dirty = false;
    };

    const sync = () => {
      const run = onscreen && !document.hidden;
      if (run && !raf) {
        lastNow = performance.now();
        dirty = true;
        raf = window.requestAnimationFrame(tick);
      } else if (!run && raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const visibility =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              onscreen = entries.some((entry) => entry.isIntersecting);
              sync();
            },
            { rootMargin: "200px" },
          );
    if (visibility) visibility.observe(host);
    else onscreen = true;
    paint(shown);
    draw();
    sync();

    const onScroll = () => measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", sync);
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            layout();
            measure();
            dirty = true;
          });
    resize?.observe(host);
    // Plates grow when their product data arrives.
    for (const element of pieceRefs.current)
      if (element) resize?.observe(element);
    const onLost = (event: Event) => event.preventDefault();
    const onRestored = () => {
      gl = hardware ? createVoyageGl(canvas) : null;
      layout();
      dirty = true;
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      visibility?.disconnect();
      resize?.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      disposeVoyageGl(gl);
      gl = null;
      flyTo.current = null;
      delete host.dataset.live;
    };
  }, []);

  return (
    <section
      ref={section}
      id="voyage"
      className="voyage"
      aria-labelledby="voyage-title"
    >
      <div className="voyage-stage">
        <canvas ref={canvasRef} className="voyage-canvas" aria-hidden="true" />
        <div ref={liteRef} className="voyage-lite" aria-hidden="true">
          <span className="voyage-lite-disk" />
          <span className="voyage-lite-shadow" />
        </div>
        <header ref={headRef} className="voyage-head">
          <h2 id="voyage-title">Fall in</h2>
          <p className="voyage-hint">Scroll to fly around the black hole.</p>
        </header>
        {pieces.length > 0 && (
          <div className="voyage-pieces">
            {pieces.slice(0, CAPTIONS.length - 1).map((piece, index) => (
              <VoyagePlate
                key={piece.editorial.slug}
                ref={(element) => {
                  pieceRefs.current[index] = element;
                }}
                editorial={piece.editorial}
                product={piece.product}
              />
            ))}
          </div>
        )}
        <div className="voyage-captions">
          {CAPTIONS.map((caption, index) => (
            <div
              key={caption.title}
              ref={(element) => {
                captionRefs.current[index] = element;
              }}
              className="voyage-caption"
            >
              <h3>{caption.title}</h3>
              <p>{caption.text}</p>
            </div>
          ))}
        </div>
        {pieces.length > 0 && (
          <nav className="voyage-rail" aria-label="Stops on the flight">
            <ol>
              {pieces.slice(0, CAPTIONS.length - 1).map((piece, index) => {
                const caption = CAPTIONS[index];
                // Midway through a stop: its piece is fully out of the hole.
                const middle =
                  caption.from + (caption.to - caption.from) * 0.55;
                return (
                  <li key={piece.editorial.slug}>
                    <a
                      ref={(element) => {
                        railRefs.current[index] = element;
                      }}
                      href={`/shop/${piece.editorial.slug}`}
                      onClick={(event) => {
                        if (!flyTo.current) return;
                        event.preventDefault();
                        flyTo.current(middle);
                      }}
                      style={
                        {
                          "--tint": piece.editorial.tint,
                        } as React.CSSProperties
                      }
                    >
                      <span className="voyage-rail-dot" aria-hidden="true" />
                      <span className="voyage-rail-name">
                        {piece.editorial.title}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              className="voyage-skip"
              onClick={() => {
                const host = section.current;
                if (!host) return;
                window.scrollTo({
                  top: host.getBoundingClientRect().bottom + window.scrollY,
                  behavior: prefersReducedMotion() ? "auto" : "smooth",
                });
              }}
            >
              Skip the flight
            </button>
          </nav>
        )}
        <div ref={exitRef} className="voyage-exit" aria-hidden="true" />
      </div>
    </section>
  );
}
