import { useEffect, useRef, type RefObject } from "react";
import { createArtWorld, type ArtWorld } from "./artWorld";
import { fall as sayFall, hear, soundDesk } from "../sound/sound";
import { LAWS, pace } from "./laws";
import type { Passage } from "./passage";
import { DWELL, easeIn, gaze, ride } from "./ride";
import {
  alive,
  ENTER,
  FALL,
  INSIDE,
  JOURNEY,
  settled,
  WALK,
  walk,
  walkFrom,
  type WorldId,
} from "./scene";
import { createWorldSound, type WorldSound } from "./worldSound";

/** What the slider and the button in the hole drive. */
export type Journey = { go: (travel: number) => void; fall: () => void };

/** The ride with reduced motion: still after still, and how long on each. */
const STILLS = [0, INSIDE, 7, JOURNEY];
const STILL_MS = 1600;

/** Seconds the print's objects take to fly into their places. */
const GATHERING = 0.9;
/** Carried, the walk into the print is this much quicker. */
const BRISK = 1.5;
/** Opened from a page, the picture is there this long before the walk's own
 *  pause: the page is still falling away. */
const OPENING = 0.3;
/** Let go in the doorway, it goes on through (or back out) after this. */
const LET_GO = 260;

/** Seconds the fall into the hole takes. */
const FALLING = 0.95;
/** At the hole, how much further you must push on to fall in, and how long
 *  after arriving that starts to count: a trackpad's own glide never does. */
const PUSH = 1.4;
const SETTLE = 500;

/** A press this long, without moving, is a hold. */
const HOLD = 180;
/** Within this of the hole, it is holding things out of the next art. */
const PULL = 4.4;
/** From here on you hear the hole itself, more and more. */
const HEARD = 0.5;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/**
 * The world itself and the ways to move through it: scroll, drag up, arrow
 * keys, or the slider; the pointer, a sideways drag, or tilting the phone
 * looks around. A tap touches what is there, and in the hourglass a hold
 * stops time (laws.ts).
 *
 * It opens on the whole print, walks up to it and in through its doorway
 * (scene.ts), and stops inside; the first touch of any control takes over, and
 * going back leads out in front of the print again. At the end, pushing on
 * falls through the hole (onThrough). With reduced motion nothing moves until
 * the shopper moves it.
 *
 * `carried`, it goes by itself, in time with the world (ride.ts), touching
 * things on the way, and falls on into the next unless this is the `last`.
 * Moving it yourself takes over (onTaken); looking around and touching don't.
 */
export function WorldCanvas({
  id,
  journey,
  sound,
  carried = false,
  last: lastStop = false,
  held = false,
  gathers = false,
  next,
  passage,
  onTravel,
  onThrough,
  onFail,
  onReady,
  onTaken,
  onAsk,
}: {
  id: WorldId;
  sound: boolean;
  journey: RefObject<Journey | null>;
  /** Riding, not driving. */
  carried?: boolean;
  /** The ride stops at this one's hole. */
  last?: boolean;
  /** Waits: the way in is still in front of it. */
  held?: boolean;
  /** Out of the tunnel: its objects fly together into the print first. */
  gathers?: boolean;
  /** Where the hole leads, and what shows it (passage.ts). */
  next?: WorldId;
  passage?: RefObject<Passage | null>;
  onTravel: (travel: number) => void;
  onThrough: () => void;
  onFail: () => void;
  /** The first frame is on screen. */
  onReady?: () => void;
  /** The visitor took over. */
  onTaken?: () => void;
  /** The ride is at the hole and goes on in DWELL seconds, unless stopped. */
  onAsk?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const tell = useRef({
    onTravel,
    onThrough,
    onFail,
    onReady,
    onTaken,
    onAsk,
  });
  const riding = useRef({ carried, last: lastStop, held, gathers });
  const begin = useRef<(() => void) | null>(null);
  const beyond = useRef(next);
  useEffect(() => {
    beyond.current = next;
    tell.current = {
      onTravel,
      onThrough,
      onFail,
      onReady,
      onTaken,
      onAsk,
    };
  });
  useEffect(() => {
    riding.current = { carried, last: lastStop, held, gathers };
    begin.current?.();
  }, [carried, lastStop, held, gathers]);

  const audio = useRef<WorldSound | null>(null);
  useEffect(() => {
    const desk = sound ? soundDesk() : null;
    if (!desk) return undefined;
    const made = createWorldSound(LAWS[id], desk);
    audio.current = made;
    return () => {
      audio.current = null;
      made.dispose();
    };
  }, [id, sound]);

  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.closest<HTMLElement>("[role=dialog]");
    if (!canvas || !stage) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = new AbortController();
    const { signal } = off;
    const law = LAWS[id];
    let world: ArtWorld | null = null;
    let frame = 0;
    let last = 0;
    // The world's own time, the visitor's, and how nearly the first has been
    // brought to a stop.
    let clock = 0;
    let since = 0;
    let stop = 0;
    let holding = false;
    let holdTimer = 0;
    let pointer: { x: number; y: number } | null = null;
    let travel = 0;
    let target = 0;
    // The walk in, and how many seconds into it; when it was last moved by
    // hand; and how far the print has come together out of the tunnel.
    let walking = !still;
    let gather = !still && riding.current.gathers ? 0 : 1;
    let walked = gather < 1 ? 0 : -OPENING;
    let moved = 0;
    // Seconds carried here, what it has touched, how long it has waited at
    // the hole; and, with reduced motion, the timer to the next still.
    let ridden = 0;
    let touches: number | null = null;
    let waited = 0;
    let stills = 0;
    // 0 until the fall into the hole begins, then up to 1.
    let falling = 0;
    let arrived = 0;
    let pushed = 0;
    let from: {
      x: number;
      y: number;
      at: number;
      look: number;
      when: number;
      moved: boolean;
    } | null = null;
    const lean = { x: 0, y: 0 };
    const look = { x: 0, y: 0 };

    const inCanvas = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const wake = () => {
      if (!frame && world && !document.hidden)
        frame = requestAnimationFrame(tick);
    };
    /** The visitor's own hand on it: the ride is over. */
    const take = () => {
      if (riding.current.carried) tell.current.onTaken?.();
    };
    const go = (to: number) => {
      if (falling) return;
      take();
      walking = false;
      moved = performance.now();
      target = clamp(to, 0, JOURNEY);
      if (still) show(target);
      wake();
    };
    /** Up to the print and in, from wherever you are in front of it. */
    const walkIn = () => {
      if (still) return go(INSIDE);
      walking = true;
      walked = walkFrom(travel);
      wake();
    };
    /** Without motion: in front of the print, or inside, and a plain fade
     *  between the two. */
    const show = (to: number) => {
      if (to > 0 && to < ENTER) to = to > travel ? INSIDE : 0;
      if (to < ENTER !== travel < ENTER)
        canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], 260);
      target = to;
    };
    const fall = () => {
      if (falling) return;
      if (still) return tell.current.onThrough();
      walking = false;
      falling = 1e-6;
      from = null;
      sayFall(FALLING, true);
      // What was asked at the hole has been answered, and goes (world.css):
      // a keyboard that was on it stays in the dialog.
      if (document.activeElement?.closest(".world-next"))
        stage
          .querySelector<HTMLElement>("input[type=range]")
          ?.focus({ preventScroll: true });
      canvas.dataset.falling = "";
      wake();
    };
    const touch = (x: number, y: number) => {
      const hit = world?.tap(x, y);
      if (hit) audio.current?.touch(hit.side, hit.height);
    };
    /** Still after still: the ride for someone who asked for no motion. */
    const nextStill = () => {
      window.clearTimeout(stills);
      if (!still || !riding.current.carried) return;
      const atHole = target > JOURNEY - 0.05;
      if (atHole && !riding.current.last) tell.current.onAsk?.();
      stills = window.setTimeout(
        () => {
          if (document.hidden) return nextStill();
          const next = STILLS.find((at) => at > target + 0.05);
          if (next === undefined) {
            if (!riding.current.last) tell.current.onThrough();
            return;
          }
          show(next);
          wake();
          nextStill();
        },
        atHole ? DWELL * 1000 : STILL_MS,
      );
    };
    begin.current = () => {
      touches = null;
      waited = 0;
      nextStill();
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
      const passed = Math.max(0, (now - last) / 1000);
      const step = Math.min(0.05, passed);
      // The way in keeps real time however few frames a machine can draw.
      const real = Math.min(0.25, passed);
      last = now;
      since += step;
      const carry = riding.current.carried && !still;
      // Past the way in, the ride has the wheel (and the hourglass's clock).
      const free = !riding.current.held && !falling;
      if (free && gather < 1) gather = Math.min(1, gather + real / GATHERING);
      // It walks in first; the ride begins inside.
      if (carry && free && !walking && travel < ENTER) walkIn();
      if (carry && walking && travel >= ENTER) walking = false;
      const drives = carry && free && !walking;
      if (drives) ridden += step;
      const way = drives ? ride(law, ridden, clock) : null;
      stop +=
        (Math.max(holding ? 1 : 0, way?.stop ?? 0) - stop) *
        (1 - Math.exp(-step * 7));
      const rate = (way ? way.rate : pace(law, since)) * (1 - stop);
      if (!still) clock += step * rate;
      if (falling) {
        // The transition must finish in wall-clock time even when a slow
        // renderer drops frames. Hidden tabs resume with the existing cap.
        falling = Math.min(1, falling + real / FALLING);
        travel = Math.max(travel, JOURNEY + FALL * falling ** 3);
      } else if (way) {
        // Held by hand (the hourglass), the ride waits too.
        // At the hole it stays put while it asks.
        const push = waited
          ? (JOURNEY - travel) * 4
          : way.speed * easeIn(travel);
        travel = clamp(
          travel + push * step * (holding ? 0 : 1),
          ENTER,
          JOURNEY,
        );
        target = travel;
        if (touches !== null && way.touches > touches) {
          const spot = world?.pick(way.touches);
          if (spot && travel < JOURNEY - 0.8) touch(spot.x, spot.y);
        }
        touches = way.touches;
        if (travel > JOURNEY - 0.13 && !holding) {
          if (!waited && !riding.current.last) tell.current.onAsk?.();
          waited += step;
          if (waited > DWELL && !riding.current.last) fall();
        }
      } else if (walking) {
        if (free && gather >= 1) walked += real * (carry ? BRISK : 1);
        travel = walk(walked);
        target = travel;
        if (walked >= WALK) walking = false;
      } else if (still) travel = target;
      else {
        if (!from && now - moved > LET_GO) target = settled(target);
        travel += (target - travel) * (1 - Math.exp(-real * 5));
      }
      const follow = still ? 1 : 1 - Math.exp(-step * 4);
      const drift = carry && !from ? gaze(law, since) : { x: 0, y: 0 };
      lean.x += (look.x + drift.x - lean.x) * follow;
      lean.y += (look.y + drift.y - lean.y) * follow;
      if (travel < JOURNEY - 0.12) arrived = 0;
      else arrived ||= now;
      world?.draw(
        { travel, leanX: lean.x, leanY: lean.y },
        { time: clock, now: since, stop, pointer, gather },
      );
      if (!still && world && passage?.current && beyond.current)
        passage.current.near(
          beyond.current,
          clamp((travel - (JOURNEY - PULL)) / (PULL - 0.6), 0, 1),
          falling,
          world.hole(),
          step,
        );
      const depth = clamp(travel / JOURNEY, 0, 1);
      audio.current?.update(depth, clock, rate, alive(travel));
      hear("world", {
        near: 0.12 + 0.88 * clamp((depth - HEARD) / (1 - HEARD), 0, 1) ** 1.6,
        tension: way && waited ? clamp(waited / DWELL, 0, 1) : 0,
        inside: 0,
      });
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
        // Its first picture is there before it is shown.
        last = performance.now();
        made.draw(
          { travel, leanX: 0, leanY: 0 },
          { time: 0, now: 0, stop: 0, pointer: null, gather },
        );
        canvas.dataset.ready = "";
        tell.current.onReady?.();
        nextStill();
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
        from = {
          x: event.clientX,
          y: event.clientY,
          at: target,
          look: look.x,
          when: performance.now(),
          moved: false,
        };
        pointer = inCanvas(event);
        if (law === "time" && !still)
          holdTimer = window.setTimeout(() => {
            if (from && !from.moved && travel > 1) holding = true;
          }, HOLD);
        wake();
      },
      { signal },
    );
    stage.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType === "mouse" || from) pointer = inCanvas(event);
        if (from) {
          const up = from.y - event.clientY;
          if (Math.hypot(up, event.clientX - from.x) > 6) from.moved = true;
          // Still on the spot: not a drag yet, whatever it turns out to be.
          if (!from.moved) return;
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
          if (event.target === canvas && pointer)
            canvas.style.cursor = world?.over(pointer.x, pointer.y)
              ? "pointer"
              : "";
          look.x = (event.clientX / window.innerWidth - 0.5) * 0.2;
          look.y = (0.5 - event.clientY / window.innerHeight) * 0.14;
        }
      },
      { signal },
    );
    const drop = () => {
      from = null;
      holding = false;
      window.clearTimeout(holdTimer);
    };
    canvas.addEventListener(
      "pointerup",
      (event) => {
        const tapped =
          from && !from.moved && performance.now() - from.when < 400;
        drop();
        if (tapped && world) {
          const { x, y } = inCanvas(event);
          if (travel > 1) touch(x, y);
          // Touching the print goes into it.
          else if (!walking && !falling) walkIn();
        }
        // A finger that has left points nowhere.
        if (event.pointerType !== "mouse") pointer = null;
        wake();
      },
      { signal },
    );
    stage.addEventListener(
      "pointerleave",
      () => {
        pointer = null;
      },
      { signal },
    );
    // Tilting a phone looks around it, from however it was being held. Not on
    // an iPhone: Safari puts a permission question in front of it, and a shop
    // shouldn't ask for that.
    const Tilt = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & { requestPermission?: unknown })
      | undefined;
    if (
      Tilt &&
      !Tilt.requestPermission &&
      !still &&
      window.matchMedia("(pointer: coarse)").matches
    ) {
      let rest: { side: number; up: number } | null = null;
      window.addEventListener(
        "deviceorientation",
        ({ beta, gamma }) => {
          if (beta === null || gamma === null || from) return;
          rest ??= { side: gamma, up: beta };
          // Slowly takes the way it is held now as level.
          rest.side += (gamma - rest.side) * 0.004;
          rest.up += (beta - rest.up) * 0.004;
          look.x = clamp((gamma - rest.side) * 0.006, -0.16, 0.16);
          look.y = clamp((rest.up - beta) * 0.005, -0.1, 0.1);
        },
        { signal },
      );
    }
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
      window.clearTimeout(holdTimer);
      window.clearTimeout(stills);
      begin.current = null;
      hear("world", null);
      sizes.disconnect();
      cancelAnimationFrame(frame);
      journey.current = null;
      world?.dispose();
    };
  }, [id, journey, passage]);

  return <canvas ref={ref} className="world-room" aria-hidden="true" />;
}
