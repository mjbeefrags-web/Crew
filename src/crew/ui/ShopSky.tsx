import { useEffect, useRef } from "react";
import {
  getSceneBudget,
  startAmbientLoop,
  subscribeGraphics,
} from "../../lib/graphicsBudget";
import { createResolutionControl } from "../horizon/adapt";
import { createNovas, phase } from "../horizon/nova";
import {
  createShopSkyGl,
  disposeShopSkyGl,
  drawShopSky,
  NOVAS,
  type ShopSkyGl,
} from "../horizon/shopSkyGl";
import { createStarField, SKY_DRIFT } from "../horizon/stars";
import { rayTier } from "../horizon/tier";
import {
  openShutter,
  turnBetween,
  type Shot,
  type View,
} from "../horizon/trail";
import type { Vec3 } from "../horizon/voyageGl";
import "../styles/sky.css";

/**
 * The shop's sky: the stars that stream past the black hole, behind every
 * piece. Scrolling turns the camera, so they travel and trail with the page
 * and glide to rest a moment after it. Point at something (or reach it with
 * the keyboard) and a supernova goes off behind it in its colour; each piece
 * also sets one off as it arrives mid-screen, which is how phones see them.
 *
 * Decoration only: hidden from assistive technology, takes no clicks. One
 * still sky for reduced motion; a painted sky where WebGL isn't up to it.
 */

/** The page's scroll turns the sky this much: far away, so slower. */
const PARALLAX = 0.42;
/** Seconds the sky takes to catch up with the scrollbar. */
const GLIDE = 0.12;
/** Half the screen's shorter side, as an angle: the flight's middle lens. */
const TAN_HALF = Math.tan((24 * Math.PI) / 180);

type Colour = readonly [number, number, number];
const GOLD: Colour = [1, 0.78, 0.32];

function parse(value: string): Colour | null {
  const hex = /^\s*#([0-9a-f]{6})\s*$/i.exec(value);
  if (hex) {
    const n = Number.parseInt(hex[1]!, 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const rgb = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(value);
  return rgb
    ? [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255]
    : null;
}

/** What can be pointed at, how far its supernova reaches, and from where. */
const TARGETS: readonly {
  match: string;
  reach: (box: DOMRect) => number;
  /** Where in the box, down from its top (0.5: the middle). */
  from?: number;
  power?: number;
}[] = [
  {
    match: ".lineup-piece",
    reach: (box) => Math.min(340, box.width * 0.8),
    from: 0.04,
  },
  { match: ".feature-photo", reach: (box) => box.height * 0.56 },
  // As a piece arrives. Its own, so pointing at the photo sets off another.
  { match: ".feature-media", reach: (box) => box.height * 0.5, power: 0.85 },
  { match: ".card-link", reach: (box) => box.width * 0.78, from: 0.4 },
  { match: ".quick-swatch", reach: () => 84 },
  { match: ".quick-size", reach: () => 74, power: 0.6 },
  { match: ".feature-view", reach: () => 110, power: 0.7 },
  { match: ".rail-piece", reach: () => 120, from: 1.1, power: 0.7 },
  { match: ".feature-title a", reach: () => 230, power: 0.6 },
  // About and Contact share the sky (and an arrival, [data-nova-arrive]).
  { match: "[data-nova-arrive]", reach: (box) => box.height * 0.5, power: 0.8 },
  { match: ".about-plate", reach: (box) => box.height * 0.6 },
  {
    match: ".index-row",
    reach: (box) => 90 + box.width * 0.22,
    from: 0.5,
    power: 0.75,
  },
  { match: ".topic", reach: () => 90, power: 0.6 },
  {
    match: ".contact-facts a, .about-order-links a",
    reach: () => 120,
    power: 0.6,
  },
  {
    match:
      ".quick-add, .feature-cta, .shop-refine, .shop-end a, .chip, .about-cta, .about-close .btn, .contact-send",
    reach: (box) => 60 + box.width * 0.42,
    power: 0.6,
  },
];
const ANY = TARGETS.map((target) => target.match)
  .filter(
    (match) => match !== ".feature-media" && match !== "[data-nova-arrive]",
  )
  .join(", ");

/** A swatch burns in its own colour; everything else in its piece's. */
function colourOf(element: Element): Colour {
  const tint =
    parse(getComputedStyle(element).getPropertyValue("--tint")) ?? GOLD;
  const dot = element.matches(".quick-swatch")
    ? element.querySelector("span")
    : null;
  const own = dot && parse(getComputedStyle(dot).backgroundColor);
  if (!own) return tint;
  // A dark garment still has to give light: lift it, and lend it the tint.
  const top = Math.max(...own);
  const lift = Math.max(1, 0.85 / Math.max(top, 0.05));
  const share = top < 0.25 ? 0.6 : 0;
  return own.map(
    (value, i) => Math.min(1, value * lift) * (1 - share) + tint[i]! * share,
  ) as [number, number, number];
}

export function ShopSky({ view }: { view: string }) {
  const host = useRef<HTMLDivElement | null>(null);
  // A changed list has new pieces to watch for; the sky itself carries on.
  const watch = useRef<(() => void) | null>(null);

  useEffect(() => {
    const box = host.current;
    const shop = box?.nextElementSibling;
    if (!box || !shop) return undefined;
    const still = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const novas = createNovas(NOVAS);
    const places = new WeakMap<object, number>();
    let disposed = false;
    let stopDrawing: (() => void) | null = null;

    /* ---------------- what sets a supernova off ---------------- */

    const moving = () => !still && getSceneBudget("viewer").animate;
    const ignite = (element: Element) => {
      const target = TARGETS.find((item) => element.matches(item.match));
      if (!target || !moving()) return;
      places.set(element, target.from ?? 0.5);
      const lit = novas.ignite({
        key: element,
        reach: target.reach(element.getBoundingClientRect()),
        colour: colourOf(element),
        power: target.power ?? 1,
      });
      if (lit) box.dataset.nova = element.className.split(" ")[0];
    };
    let pointed: Element | null = null;
    let waiting = 0;
    const point = (element: Element | null) => {
      if (element === pointed) return;
      window.clearTimeout(waiting);
      if (pointed) novas.release(pointed);
      pointed = element;
      if (!element) return;
      // A pointer only passing over on its way elsewhere sets nothing off.
      const attempt = () => {
        if (pointed !== element || disposed) return;
        ignite(element);
        if (!novas.blasts.some((blast) => blast.key === element))
          waiting = window.setTimeout(attempt, 120);
      };
      waiting = window.setTimeout(attempt, 70);
    };
    const over = (event: Event) => {
      if ((event as PointerEvent).pointerType === "touch") return;
      point((event.target as Element).closest?.(ANY) ?? null);
    };
    const tap = (event: Event) => {
      if ((event as PointerEvent).pointerType !== "touch") return;
      const element = (event.target as Element).closest?.(ANY);
      if (!element) return;
      ignite(element);
      window.setTimeout(() => novas.release(element), 500);
    };
    const focus = (event: Event) => {
      const element = event.target as Element;
      if (element.matches(":focus-visible")) point(element.closest(ANY));
    };
    const out = () => point(null);
    const pointer = { x: 0, y: 0, on: 0 };
    const follow = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.on = 1;
    };
    shop.addEventListener("pointerover", over);
    shop.addEventListener("pointerleave", out);
    shop.addEventListener("pointerdown", tap, { passive: true });
    shop.addEventListener("focusin", focus);
    shop.addEventListener("focusout", out);
    window.addEventListener("pointermove", follow, { passive: true });

    // A piece arriving mid-screen lights the sky behind it as it settles.
    const arrivals =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              for (const { target, isIntersecting } of entries) {
                const piece = target.matches("[data-nova-arrive]")
                  ? target
                  : target.querySelector(".feature-media");
                if (!piece) continue;
                if (isIntersecting) ignite(piece);
                else novas.release(piece);
              }
            },
            { rootMargin: "-56% 0px -44% 0px" },
          );
    const watchPieces = () => {
      arrivals?.disconnect();
      for (const piece of shop.querySelectorAll(".feature, [data-nova-arrive]"))
        arrivals?.observe(piece);
    };
    watch.current = watchPieces;
    watchPieces();

    /* ------------------------ drawing it ------------------------ */

    const fresh = () => {
      const canvas = document.createElement("canvas");
      box.replaceChildren(canvas);
      return canvas;
    };
    /** A supernova's place on screen; gone once its element is. */
    const placeOf = (key: object) => {
      const element = key as Element;
      if (!element.isConnected) {
        novas.release(key);
        return null;
      }
      const rect = element.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height * (places.get(key) ?? 0.5),
      };
    };

    const painted = () => {
      const canvas = fresh();
      const context = canvas.getContext("2d");
      if (!context) return;
      // The stars are painted once, on two sheets that glimmer in turn; from
      // then on a frame only slides them, which any phone can afford.
      const sheets = [0, 1].map(() => document.createElement("canvas"));
      const paint = (width: number, height: number) => {
        for (const sheet of sheets) {
          sheet.width = width;
          sheet.height = height;
          const ink = sheet.getContext("2d");
          if (!ink) continue;
          const field = createStarField();
          field.resize(width, height);
          field.draw(ink, 0, width / 2, height / 2, 0.01);
        }
      };
      let time = 0;
      let last = 0;
      const draw = (now: number) => {
        const width = box.clientWidth;
        const height = box.clientHeight;
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          paint(width, height);
        }
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        context.clearRect(0, 0, width, height);
        if (moving()) time += dt;
        const wrap = (value: number, size: number) =>
          ((value % size) + size) % size;
        const x = wrap(SKY_DRIFT[0] * time, width);
        const y = wrap(
          SKY_DRIFT[1] * time - (still ? 0 : window.scrollY * PARALLAX),
          height,
        );
        sheets.forEach((sheet, index) => {
          context.globalAlpha = 0.62 + 0.2 * Math.sin(time * 1.3 + index * 2.4);
          for (const left of [x - width, x])
            for (const top of [y - height, y])
              context.drawImage(sheet, left, top);
        });
        novas.step(dt);
        for (const blast of novas.blasts) {
          const at = placeOf(blast.key);
          if (!at) continue;
          const { radius, strength, flash } = phase(blast);
          const rgb = blast.colour.map((v) => Math.round(v * 255)).join(" ");
          const reach = radius * 1.2;
          const glow = context.createRadialGradient(
            at.x,
            at.y,
            0,
            at.x,
            at.y,
            reach,
          );
          glow.addColorStop(0, `rgb(${rgb} / ${0.5 * flash + 0.1})`);
          glow.addColorStop(0.62, `rgb(${rgb} / 0.14)`);
          glow.addColorStop(0.82, `rgb(${rgb} / 0.5)`);
          glow.addColorStop(1, `rgb(${rgb} / 0)`);
          context.globalAlpha = strength;
          context.fillStyle = glow;
          context.fillRect(at.x - reach, at.y - reach, reach * 2, reach * 2);
        }
        context.globalAlpha = 1;
      };
      box.dataset.sky = "painted";
      stopDrawing = startAmbientLoop(draw, { scene: "viewer", fps: 30 });
    };

    const live = (state: ShopSkyGl, canvas: HTMLCanvasElement) => {
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      const ratio = () =>
        Math.min(
          window.devicePixelRatio || 1,
          coarse ? 1 : Math.max(1, getSceneBudget("viewer").maxPixelRatio),
        );
      const control = createResolutionControl({ start: 1, floor: 0.6 });
      const nova = new Float32Array(NOVAS * 4);
      const glow = new Float32Array(NOVAS * 4);
      const flash = new Float32Array(NOVAS);
      const shots: Shot<View>[] = [];
      const started = performance.now();
      let width = 0;
      let height = 0;
      let pixel = 1;
      let scrolled = window.scrollY;
      let lean = 0;
      let lamp = 0;
      let last = 0;
      let drawn = 0;
      let frame = 0;

      const size = () => {
        width = box.clientWidth;
        height = box.clientHeight;
        pixel = ratio() * control.scale;
        canvas.width = Math.max(2, Math.round(width * pixel));
        canvas.height = Math.max(2, Math.round(height * pixel));
      };

      const draw = (now: number) => {
        const time = (now - started) / 1000;
        const plain = TAN_HALF / (Math.min(width, height) / 2);
        // Down the page is down the sky, swaying to the side of each piece.
        const pitch = -scrolled * PARALLAX * plain;
        const yaw =
          0.11 * Math.sin((scrolled / Math.max(height, 1)) * Math.PI) +
          lean * 0.02 +
          time * 0.004;
        const [sp, cp, sy, cy] = [
          Math.sin(pitch),
          Math.cos(pitch),
          Math.sin(yaw),
          Math.cos(yaw),
        ];
        const forward: Vec3 = [sy * cp, sp, -cy * cp];
        const right: Vec3 = [cy, 0, sy];
        const up: Vec3 = [-sy * sp, cp, cy * sp];
        const camera = {
          position: [0, 0, 1] as Vec3,
          right,
          up,
          forward,
          tanHalf: TAN_HALF,
          distance: 1,
        };
        const { then, stretch } = openShutter(shots, camera, now / 1000);
        const { aim } = turnBetween(then, camera, stretch);
        glow.fill(0);
        novas.blasts.forEach((blast, i) => {
          const at = placeOf(blast.key);
          if (!at || i >= NOVAS) return;
          const look = phase(blast);
          nova.set(
            [at.x - width / 2, height / 2 - at.y, look.radius, blast.seed],
            i * 4,
          );
          glow.set([...blast.colour, look.strength], i * 4);
          flash[i] = look.flash;
        });
        drawShopSky(state, {
          width: canvas.width,
          height: canvas.height,
          pixel,
          plain,
          time,
          right,
          up,
          forward,
          turn: aim,
          pointer: [pointer.x - width / 2, height / 2 - pointer.y, lamp],
          nova,
          glow,
          flash,
        });
      };

      const loop = (now: number) => {
        frame = requestAnimationFrame(loop);
        const gap = last ? now - last : 16;
        last = now;
        const dt = Math.min(0.1, gap / 1000);
        const behind = window.scrollY - scrolled;
        scrolled += behind * (1 - Math.exp(-dt / GLIDE));
        if (Math.abs(behind) < 0.3) scrolled = window.scrollY;
        const aside = pointer.on ? (pointer.x / width) * 2 - 1 : 0;
        lean += (aside - lean) * (1 - Math.exp(-dt / 0.5));
        lamp += (pointer.on - lamp) * (1 - Math.exp(-dt / 0.3));
        novas.step(dt);
        // Every frame while something moves; the resting drift needs fewer.
        const busy =
          Math.abs(behind) > 0.3 ||
          Math.abs(aside - lean) > 0.01 ||
          novas.blasts.some((blast) => blast.age < 3 || blast.left >= 0);
        const rest = 1000 / Math.max(1, getSceneBudget("ambient").fps);
        if (!busy && now - drawn < rest - 4) return;
        drawn = now;
        draw(now);
        const change = busy ? control.observe(gap, 1000 / 60) : null;
        if (change === "give-up") {
          disposeShopSkyGl(state);
          stop();
          painted();
        } else if (change) size();
      };
      const stop = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        resized.disconnect();
        document.removeEventListener("visibilitychange", sync);
        unsubscribe();
      };
      const sync = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        if (document.hidden) return;
        if (moving()) frame = requestAnimationFrame(loop);
        else draw(performance.now());
      };
      const resized = new ResizeObserver(() => {
        size();
        // A resized canvas is blank until it is drawn again.
        draw(performance.now());
      });
      const unsubscribe = subscribeGraphics(sync);
      document.addEventListener("visibilitychange", sync);
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        if (disposed) return;
        stop();
        painted();
      });
      size();
      draw(performance.now());
      resized.observe(box);
      box.dataset.sky = "live";
      sync();
      stopDrawing = () => {
        stop();
        disposeShopSkyGl(state);
      };
    };

    // The photos come first: the sky starts once the page has settled.
    const begin = () => {
      if (disposed) return;
      if (rayTier() !== "live") return painted();
      const canvas = fresh();
      void createShopSkyGl(canvas).then((state) => {
        if (disposed) disposeShopSkyGl(state);
        else if (state) live(state, canvas);
        else painted();
      });
    };
    const idle = typeof window.requestIdleCallback === "function";
    const soon = idle
      ? window.requestIdleCallback(begin, { timeout: 1200 })
      : window.setTimeout(begin, 300);

    return () => {
      disposed = true;
      watch.current = null;
      if (idle) window.cancelIdleCallback(soon);
      else window.clearTimeout(soon);
      window.clearTimeout(waiting);
      arrivals?.disconnect();
      stopDrawing?.();
      shop.removeEventListener("pointerover", over);
      shop.removeEventListener("pointerleave", out);
      shop.removeEventListener("pointerdown", tap);
      shop.removeEventListener("focusin", focus);
      shop.removeEventListener("focusout", out);
      window.removeEventListener("pointermove", follow);
    };
  }, []);

  useEffect(() => watch.current?.(), [view]);

  return <div ref={host} className="shop-sky" aria-hidden="true" />;
}
