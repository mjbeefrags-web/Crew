import { useEffect, useRef, type RefObject } from "react";
import { createArtWorld, type ArtWorld } from "./artWorld";
import { FALL, INSIDE, JOURNEY, type WorldId } from "./scene";

/** What the slider and the button in the hole drive. */
export type Journey = { go: (travel: number) => void; fall: () => void };

/** Seconds the fall into the hole takes. */
const FALLING = 0.95;
/** At the hole, how much further you must push on to fall in, and how long
 *  after arriving that starts to count: a trackpad's own glide never does. */
const PUSH = 1.4;
const SETTLE = 500;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/**
 * The world itself and the ways to move through it: scroll, drag up, arrow
 * keys, or the slider; the pointer (or a sideways drag) looks around.
 *
 * On opening it glides through the picture once and stops inside; the first
 * touch of any control takes over. At the end, pushing on falls through the
 * hole (onThrough). With reduced motion nothing moves until the shopper
 * moves it.
 */
export function WorldCanvas({
  id,
  journey,
  onTravel,
  onThrough,
  onFail,
}: {
  id: WorldId;
  journey: RefObject<Journey | null>;
  onTravel: (travel: number) => void;
  onThrough: () => void;
  onFail: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const tell = useRef({ onTravel, onThrough, onFail });
  useEffect(() => {
    tell.current = { onTravel, onThrough, onFail };
  });

  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.closest<HTMLElement>("[role=dialog]");
    if (!canvas || !stage) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = new AbortController();
    const { signal } = off;
    let world: ArtWorld | null = null;
    let frame = 0;
    let last = 0;
    let clock = 0;
    let travel = 0;
    let target = 0;
    let gliding = !still;
    let glide = 0;
    // 0 until the fall into the hole begins, then up to 1.
    let falling = 0;
    let arrived = 0;
    let pushed = 0;
    let from: { x: number; y: number; at: number; look: number } | null = null;
    const lean = { x: 0, y: 0 };
    const look = { x: 0, y: 0 };

    const wake = () => {
      if (!frame && world && !document.hidden)
        frame = requestAnimationFrame(tick);
    };
    const go = (to: number) => {
      if (falling) return;
      gliding = false;
      target = clamp(to, 0, JOURNEY);
      wake();
    };
    const fall = () => {
      if (falling) return;
      if (still) return tell.current.onThrough();
      gliding = false;
      falling = 1e-6;
      from = null;
      wake();
    };
    /** Go this much further; at the hole, enough of it falls in. */
    const move = (by: number) => {
      const there = arrived && performance.now() - arrived > SETTLE;
      pushed = there && by > 0 ? pushed + by : 0;
      if (pushed > PUSH) fall();
      else go(target + by);
    };
    journey.current = { go, fall };

    function tick(now: number) {
      frame = 0;
      const step = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      if (!still) clock += step;
      if (falling) {
        falling = Math.min(1, falling + step / FALLING);
        travel = Math.max(travel, JOURNEY + FALL * falling ** 3);
      } else if (gliding) {
        // Hold on the print for a moment, then lean in and go through.
        glide += step;
        const t = clamp((glide - 0.7) / 4.2, 0, 1);
        travel = INSIDE * (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
        target = travel;
        if (t >= 1) gliding = false;
      } else if (still) travel = target;
      else travel += (target - travel) * (1 - Math.exp(-step * 5));
      const follow = still ? 1 : 1 - Math.exp(-step * 4);
      lean.x += (look.x - lean.x) * follow;
      lean.y += (look.y - lean.y) * follow;
      if (travel < JOURNEY - 0.12) arrived = 0;
      else arrived ||= now;
      world?.draw({ travel, leanX: lean.x, leanY: lean.y }, clock);
      tell.current.onTravel(travel);
      // All dark: the next world opens out of it.
      if (falling >= 1) return tell.current.onThrough();
      // Standing still, reduced motion needs no more frames.
      if (!still) wake();
    }

    void createArtWorld(canvas, id).then(
      (made) => {
        if (signal.aborted) return made.dispose();
        world = made;
        canvas.dataset.ready = "";
        last = performance.now();
        wake();
      },
      () => {
        if (!signal.aborted) tell.current.onFail();
      },
    );

    const sizes = new ResizeObserver(() => {
      world?.resize();
      wake();
    });
    sizes.observe(canvas);
    document.addEventListener(
      "visibilitychange",
      () => {
        last = performance.now();
        wake();
      },
      { signal },
    );
    canvas.addEventListener("webglcontextlost", () => tell.current.onFail(), {
      signal,
    });

    stage.addEventListener(
      "wheel",
      (event) => {
        if (event.ctrlKey) return;
        event.preventDefault();
        move(event.deltaY * (event.deltaMode === 1 ? 24 : 1) * 0.0026);
      },
      { passive: false, signal },
    );
    // Drag: up goes in, sideways looks around.
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button) return;
        canvas.setPointerCapture(event.pointerId);
        from = { x: event.clientX, y: event.clientY, at: target, look: look.x };
      },
      { signal },
    );
    stage.addEventListener(
      "pointermove",
      (event) => {
        if (from) {
          const up = from.y - event.clientY;
          const to = from.at + up * 0.011;
          // Started at the hole and dragged on past it: in you go.
          if (from.at > JOURNEY - 0.12 && to > JOURNEY + PUSH) return fall();
          if (Math.abs(up) > 6) go(to);
          look.x = clamp(
            from.look - (event.clientX - from.x) * 0.0007,
            -0.16,
            0.16,
          );
          wake();
        } else if (event.pointerType === "mouse" && !still) {
          look.x = (event.clientX / window.innerWidth - 0.5) * 0.2;
          look.y = (0.5 - event.clientY / window.innerHeight) * 0.14;
        }
      },
      { signal },
    );
    const drop = () => {
      from = null;
    };
    canvas.addEventListener("pointerup", drop, { signal });
    canvas.addEventListener("pointercancel", drop, { signal });
    stage.addEventListener(
      "keydown",
      (event) => {
        // The slider has its own arrow keys.
        if ((event.target as HTMLElement).matches("input")) return;
        const by: Record<string, number> = {
          ArrowDown: 0.7,
          PageDown: 2,
          ArrowUp: -0.7,
          PageUp: -2,
        };
        if (!(event.key in by)) return;
        event.preventDefault();
        move(by[event.key]);
      },
      { signal },
    );

    return () => {
      off.abort();
      sizes.disconnect();
      cancelAnimationFrame(frame);
      journey.current = null;
      world?.dispose();
    };
  }, [id, journey]);

  return <canvas ref={ref} className="world-room" aria-hidden="true" />;
}
