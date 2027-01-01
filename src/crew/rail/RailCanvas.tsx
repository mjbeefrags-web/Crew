import { useEffect, useRef, type RefObject } from "react";
import {
  getGraphicsState,
  isCovered,
  subscribeGraphics,
} from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { registerStill } from "../lib/still";
import { createResolutionControl } from "../horizon/adapt";
import { rayTier } from "../horizon/tier";
import { picture, type Rail, type Scene } from "./line";
import { createRailGl, hoodieAt, type RailGl } from "./railGl";

const SHAPES = "/images/rail/shapes.png";

const load = async (src: string, urgent = false) => {
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = urgent ? "high" : "low";
  image.src = src;
  await image.decode();
  return image;
};
const once = new Map<string, Promise<ImageData>>();
/** Every hoodie's thickness, read back as numbers (scripts/cut-rail.py). */
const loadShapes = () => {
  const known = once.get(SHAPES);
  if (known) return known;
  const made = load(SHAPES, true).then((image) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  });
  once.set(SHAPES, made);
  made.catch(() => once.delete(SHAPES));
  return made;
};

const keepsStill = () => {
  const { effective, reason } = getGraphicsState();
  return (
    prefersReducedMotion() ||
    (effective === "still" && reason !== "performance")
  );
};

/**
 * The hoodies on the rail, drawn over the picture of the room, and the hand
 * that moves them: drag or flick sideways, two fingers on a trackpad, or a tap
 * on any of them. Up and down always scrolls the page. While nothing moves it
 * draws nothing at all.
 *
 * Without a graphics chip it draws nothing and says so (`onLive(false)`): the
 * page shows its prepared pictures instead (Rack.tsx).
 */
export function RailCanvas({
  keys,
  rail,
  scene,
  wake,
  onFront,
  onSettled,
  onTap,
  onLive,
}: {
  /** The hoodies' picture names, in rail order. */
  keys: readonly string[];
  rail: Rail;
  scene: Scene;
  /** Set here: call it after moving the rail from outside. */
  wake: RefObject<() => void>;
  onFront: (index: number) => void;
  onSettled: (index: number) => void;
  onTap: (index: number) => void;
  onLive: (live: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const said = useRef({ onFront, onSettled, onTap, onLive });
  said.current = { onFront, onSettled, onTap, onLive };

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return undefined;
    let canvas: HTMLCanvasElement | null = null;
    let gl: RailGl | null = null;
    let stopped = false;
    let frame = 0;
    let last = 0;
    let front = rail.front();
    let settledOn = front;
    let live = false;
    let forget = () => {};
    const saving =
      (navigator as Navigator & { connection?: { saveData?: boolean } })
        .connection?.saveData === true;
    const dense = () => Math.min(window.devicePixelRatio || 1, 2);
    const control = createResolutionControl({
      start: 1,
      floor: Math.max(0.5, 1 / dense()),
    });

    // ---- its photos: the chosen one first, then outwards from it ----
    const asked = new Set<string>();
    let loading = 0;
    // A phone shows three or four of them: the rest wait until the rail is
    // first moved, or the page has been open a moment.
    let all = scene.aspect > 1;
    const later = window.setTimeout(() => {
      all = true;
      fetchNext();
    }, 5000);
    const fetchNext = () => {
      if (!gl || stopped) return;
      all ||= !rail.arrived();
      const near = keys
        .map((_, index) => index)
        .filter((index) => all || Math.abs(rail.offset(index)) < 4)
        .sort((a, b) => Math.abs(rail.offset(a)) - Math.abs(rail.offset(b)));
      const wanted: [number, boolean][] = near.map((index) => [index, false]);
      if (!saving) wanted.splice(1, 0, [near[0]!, true]);
      for (const [index, sharp] of wanted) {
        if (loading >= 5) return;
        const src = picture(keys[index]!, sharp ? 1024 : 512);
        if (gl.has(index, sharp) || asked.has(src)) continue;
        // The next sharp one waits until the rail has stopped.
        if (sharp && !rail.arrived()) continue;
        asked.add(src);
        loading += 1;
        load(src, index === near[0])
          .then((image) => {
            gl?.give(index, image, sharp);
            if (sharp) asked.delete(src);
          })
          .catch(() => undefined)
          .finally(() => {
            loading -= 1;
            if (stopped) return;
            start();
            fetchNext();
          });
      }
    };

    const size = () => {
      if (!canvas) return;
      const box = stage.getBoundingClientRect();
      const scale = dense() * control.scale;
      const [w, h] = [
        Math.max(1, Math.round(box.width * scale)),
        Math.max(1, Math.round(box.height * scale)),
      ];
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    };

    const tick = (now: number) => {
      frame = 0;
      if (stopped) return;
      const gap = last ? now - last : 1000 / 60;
      last = now;
      rail.still = keepsStill();
      const moving = rail.step(gap / 1000);
      if (rail.front() !== front) {
        front = rail.front();
        said.current.onFront(front);
      }
      let appearing = false;
      if (gl && canvas) {
        if (moving && live) {
          const change = control.observe(gap, 1000 / 60);
          if (change) size();
        }
        appearing = gl.draw(rail, scene, gap / 1000);
        if (!live && gl.has(front, false)) {
          live = true;
          said.current.onLive(true);
        }
      }
      if (rail.arrived() && front !== settledOn) {
        settledOn = front;
        said.current.onSettled(front);
        fetchNext();
      }
      if (moving || appearing) {
        frame = requestAnimationFrame(tick);
        return;
      }
      last = 0;
      fetchNext();
    };
    const start = () => {
      if (stopped || frame || document.hidden) return;
      frame = requestAnimationFrame(tick);
    };
    wake.current = () => {
      fetchNext();
      start();
    };

    // ---- the drawing ----
    const begin = async () => {
      const shapes = await loadShapes().catch(() => null);
      if (stopped || !shapes) return;
      canvas = document.createElement("canvas");
      canvas.className = "rack-line";
      size();
      gl = createRailGl(canvas, keys, shapes);
      if (!gl) {
        canvas = null;
        return;
      }
      stage.append(canvas);
      forget = registerStill(canvas, () => gl?.draw(rail, scene, 0));
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        live = false;
        gl = null;
        said.current.onLive(false);
      });
      canvas.addEventListener("webglcontextrestored", () => {
        canvas?.remove();
        asked.clear();
        void begin();
      });
      fetchNext();
      start();
    };
    if (rayTier() !== "software") void begin();

    // ---- the hand ----
    const step = () => {
      const metres = scene.fov * scene.aspect * scene.eye[2];
      return (stage.getBoundingClientRect().width / metres) * 0.52;
    };
    let hand: {
      id: number;
      x: number;
      y: number;
      at: number;
      when: number;
      pace: number;
      dragging: boolean;
    } | null = null;
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || hand) return;
      hand = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.clientX,
        when: event.timeStamp,
        pace: 0,
        dragging: false,
      };
    };
    const move = (event: PointerEvent) => {
      if (!hand || event.pointerId !== hand.id) {
        if (event.pointerType === "mouse") point(event);
        return;
      }
      const [dx, dy] = [event.clientX - hand.x, event.clientY - hand.y];
      if (!hand.dragging) {
        if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy)) return;
        hand.dragging = true;
        hand.at = event.clientX;
        stage.setPointerCapture(hand.id);
        stage.dataset.held = "";
        rail.grab();
        fetchNext();
      }
      const places = -(event.clientX - hand.at) / step();
      const seconds = Math.max(0.001, (event.timeStamp - hand.when) / 1000);
      hand.pace = hand.pace * 0.6 + (places / seconds) * 0.4;
      hand.at = event.clientX;
      hand.when = event.timeStamp;
      rail.drag(places);
      start();
    };
    const spot = (event: PointerEvent): [number, number] => {
      const box = stage.getBoundingClientRect();
      return [
        (event.clientX - box.left) / box.width,
        (event.clientY - box.top) / box.height,
      ];
    };
    const point = (event: PointerEvent) => {
      const over = hoodieAt(rail, scene, keys.length, spot(event));
      stage.toggleAttribute("data-over", over >= 0);
    };
    const up = (event: PointerEvent) => {
      if (!hand || event.pointerId !== hand.id) return;
      const { dragging, pace, when, x, y } = hand;
      hand = null;
      delete stage.dataset.held;
      if (dragging) {
        // Held still before letting go: no throw.
        rail.release(event.timeStamp - when > 90 ? 0 : pace);
        start();
        return;
      }
      if (event.type !== "pointerup") return;
      if (Math.hypot(event.clientX - x, event.clientY - y) > 10) return;
      const index = hoodieAt(rail, scene, keys.length, spot(event));
      if (index >= 0) said.current.onTap(index);
    };
    let rolling = 0;
    const roll = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      if (!rail.held()) rail.grab();
      rail.drag((event.deltaX * (event.deltaMode ? 16 : 1)) / step());
      start();
      window.clearTimeout(rolling);
      rolling = window.setTimeout(() => {
        rail.release(0);
        start();
      }, 110);
    };
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", roll, { passive: false });

    const resized =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            size();
            start();
          });
    resized?.observe(stage);
    const seen = () => {
      last = 0;
      if (!isCovered(stage)) start();
    };
    document.addEventListener("visibilitychange", seen);
    const unsubscribe = subscribeGraphics(seen);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(rolling);
      window.clearTimeout(later);
      resized?.disconnect();
      unsubscribe();
      document.removeEventListener("visibilitychange", seen);
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up);
      stage.removeEventListener("pointercancel", up);
      stage.removeEventListener("wheel", roll);
      wake.current = () => undefined;
      forget();
      gl?.dispose();
      canvas?.remove();
      said.current.onLive(false);
    };
    // `keys` is one list for as long as this rail exists (Rack.tsx).
  }, [keys, rail, scene, wake]);

  return (
    <div
      className="rack-hand"
      ref={ref}
      // What hangs where, for scripts/rail-rows.mjs.
      data-rail={keys.join(" ")}
      aria-hidden="true"
    />
  );
}
