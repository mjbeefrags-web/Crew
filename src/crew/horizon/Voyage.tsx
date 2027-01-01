import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Product } from "../../domain/product";
import type { Editorial } from "../data/editorial";
import {
  getSceneBudget,
  isCovered,
  subscribeGraphics,
} from "../../lib/graphicsBudget";
import { prefersReducedMotion } from "../../lib/motion";
import { createResolutionControl } from "./adapt";
import { drawStop, mix3, stopLooks } from "./look";
import { composePoster, deliverPoster, POSTER } from "./poster";
import { photoFor, productTitle } from "../data/editorial";
import { carryMe, readyToCarry } from "../lib/carry";
import { bell, hear, useSound } from "../sound/sound";
import { drawDust } from "./dust";
import { warmPaint } from "./warmPaint";
import { openShutter, turnBetween, type Shot } from "./trail";
import { createFlares } from "./flare";
import { contextFor } from "./fullscreenGl";
import { isWeakDevice, voyageTier } from "./tier";
import {
  aim,
  cameraAt,
  motionAt,
  createVoyageGlAsync,
  type Camera,
  disposeVoyageGl,
  drawVoyage,
  HOLDS,
  setSkyWords,
  type Steer,
  type Vec3,
  type VoyageGl,
} from "./voyageGl";
import { createRest, restsOf } from "./rest";
import { holeOnScreen, plunge, voyageChoice, voyageLastChoice } from "./plunge";
import { paintSkyWords, WORD_ROWS } from "./skyWords";
import { VoyagePlate } from "./VoyagePlate";

/** After easing off for slowness, draw in full again this much later, then
 *  twice as long each time, up to the longest wait. */
const RELIEF_MS = 20_000;
const RELIEF_MAX_MS = 300_000;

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
    // After the opening dash is under way: the view first, then the piece.
    from: 0.034,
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

/** The stop the flight is at, as two neighbours and how far from the first
 *  to the second (0..1): the sky's word and the disk's colour crossfade
 *  through the gap between captions. Index 5 is the horizon. */
function stopsAt(progress: number) {
  const SHOULDER = 0.015;
  for (let index = 0; index < CAPTIONS.length - 1; index += 1) {
    const start = CAPTIONS[index]!.to - SHOULDER;
    const end = CAPTIONS[index + 1]!.from + SHOULDER;
    if (progress >= end) continue;
    if (progress <= start) return { a: index, b: index, mix: 0 };
    const t = (progress - start) / (end - start);
    return { a: index, b: index + 1, mix: t * t * (3 - 2 * t) };
  }
  const last = CAPTIONS.length - 1;
  return { a: last, b: last, mix: 0 };
}

/** Building toward a piece's breakout (0..1), released as it comes out. */
function tensionAt(progress: number) {
  let most = 0;
  for (let index = 0; index < CAPTIONS.length - 1; index += 1) {
    const caption = CAPTIONS[index]!;
    const local = (progress - caption.from) / (caption.to - caption.from);
    const build = clamp01((local + 0.12) / 0.48);
    const release = 1 - clamp01((local - 0.36) / 0.12);
    most = Math.max(most, Math.min(build * build, release));
  }
  return most;
}

/** The poster for one piece, over `sky` (a rendered frame or a still). */
function posterOf(piece: VoyagePiece, sky: HTMLCanvasElement | string) {
  const colour = voyageChoice.get(piece.editorial.slug) ?? "Black";
  return composePoster(sky, {
    slug: piece.editorial.slug,
    title: piece.product
      ? productTitle(piece.product.name)
      : piece.editorial.title,
    world: piece.editorial.world,
    line: piece.editorial.line,
    tint: piece.editorial.tint,
    photo: photoFor(piece.editorial.slug, colour, piece.editorial.artwork),
  });
}

/** The pieces seen on the flight (each counted once it has fully come out
 *  of the hole), kept on this device so the rail remembers them. */
const SEEN_KEY = "crew-voyage-seen";
function loadSeen(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((slug): slug is string => typeof slug === "string")
      : [];
  } catch {
    return [];
  }
}
function saveSeen(slugs: readonly string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(slugs));
  } catch {
    // Private mode or storage full: the flight still works, it just forgets.
  }
}

export function Voyage({ pieces = [] }: { pieces?: readonly VoyagePiece[] }) {
  const navigate = useNavigate();
  const sound = useSound((state) => state.on);
  const toggleSound = useSound((state) => state.toggle);
  const [seen, setSeen] = useState<readonly string[]>([]);
  // "Save your horizon": the button's state, and the job the flight sets up
  // (it owns the renderer).
  const [poster, setPoster] = useState<
    "idle" | "working" | "shared" | "saved" | "failed"
  >("idle");
  const posterJob = useRef<(() => Promise<Blob | null>) | null>(null);
  const posterSlug = useRef("");
  const savePoster = async () => {
    if (!posterJob.current || poster === "working") return;
    setPoster("working");
    try {
      const blob = await posterJob.current();
      if (!blob) throw new Error("no poster");
      const result = await deliverPoster(blob, posterSlug.current);
      setPoster(result === "cancelled" ? "idle" : result);
    } catch {
      setPoster("failed");
    }
    window.setTimeout(() => setPoster("idle"), 2600);
  };
  useEffect(() => setSeen(loadSeen()), []);
  const markSeen = useRef((slug: string) => {
    setSeen((before) => {
      if (before.includes(slug)) return before;
      const after = [...before, slug];
      saveSeen(after);
      return after;
    });
  });
  const piecesRef = useRef(pieces);
  piecesRef.current = pieces;

  // Through the horizon, into the piece's page, in the colour chosen on its
  // plate during the flight (if one was).
  const fallInto =
    (slug: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      const colour = voyageChoice.get(slug);
      plunge(
        null,
        {
          x: holeOnScreen.x || innerWidth / 2,
          y: holeOnScreen.y || innerHeight / 2,
        },
        () =>
          navigate(`/shop/${slug}`, {
            state: colour ? { colour } : undefined,
          }),
      );
    };
  const section = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dustRef = useRef<HTMLCanvasElement | null>(null);
  const liteRef = useRef<HTMLDivElement | null>(null);
  // The rendered stills (public/images/voyage), fetched only when the flight
  // shows them: while the live view warms up, on lighter devices, and as
  // the one still frame for reduced motion.
  const [stills, setStills] = useState(false);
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
      setStills(true);
      // No flight to borrow a frame from: the poster uses the still of the
      // piece whose colour was chosen last (or the first).
      posterJob.current = async () => {
        const stops = piecesRef.current.slice(0, CAPTIONS.length - 1);
        const index = Math.max(
          0,
          stops.findIndex(
            (piece) => piece.editorial.slug === voyageLastChoice.slug,
          ),
        );
        const piece = stops[index];
        if (!piece) return null;
        posterSlug.current = piece.editorial.slug;
        return posterOf(
          piece,
          `/images/voyage/stop-${index + 1}-portrait.webp`,
        );
      };
      return () => {
        posterJob.current = null;
      };
    }

    // Phones get the same flight, drawn at a lower resolution with longer
    // integration steps; dynamic resolution then tunes it to the device.
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    // Tiers. Hardware WebGL draws the flight everywhere, old Android phones and
    // older laptops included: weak ones get the lighter shader (CREW_LITE) and
    // a smaller buffer. Only software WebGL, data saver and reduced motion get
    // the rendered stills. Everyone starts on the stills too, while the shader
    // compiles in the background, and changes over when it is ready.
    const tier = voyageTier(() => contextFor(canvas, "high-performance"));
    const live = tier === "live" || tier === "small";
    const lite = live && (tier === "small" || isWeakDevice());
    const STEP_SCALE = lite ? 1.7 : coarse ? 1.5 : 1;
    const MAX_STEP = lite ? 2.4 : 2;
    const MAX_RATIO = Math.min(
      window.devicePixelRatio || 1,
      lite ? 1 : coarse ? 1 : 1.5,
    );
    // Start sharp on desktop; never fall below MIN_SCALE (below that the
    // photon ring breaks into visible dots). Weak devices start low and may
    // go lower: a soft live hole beats a slideshow, and the flight is theirs.
    const MIN_SCALE = lite ? 0.4 : coarse ? 0.5 : 0.65;
    // Quick to react: the flight is where a slow frame is felt.
    const control = createResolutionControl({
      start: lite ? 0.6 : coarse ? 0.85 : 1,
      ceiling: 1,
      floor: MIN_SCALE,
      step: 0.85,
      downAfterMs: 450,
      upAfterMs: 900,
      settleMs: 350,
    });
    let gl: VoyageGl | null = null;
    // How much less each frame is made to cost, 0 to 2 (easeOff, below).
    let relief = 0;
    let reliefTimes = 0;
    let reliefUntil = 0;
    host.dataset.mode = "lite";
    // Why the stills are showing, for diagnosis on a real device.
    host.dataset.stills = live ? "warming" : tier;
    host.dataset.live = "";
    host.dataset.quality = live ? (lite ? "lite" : "full") : "";
    setStills(true);

    // Layout, read once per resize, never per frame.
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let wide = vw >= 760;
    let centreY = wide ? 0.5 : 0.56;
    let header = 64;
    let plates: {
      w: number;
      h: number;
      light: HTMLElement | null;
      pops: HTMLElement | null;
      out: string;
    }[] = [];
    let top = 0;
    let travel = 1;
    // The hole's own buffer. All that a change of resolution needs: nothing
    // is measured and the dust keeps its canvas, so the step costs no layout.
    let skyWidth = 0;
    let skyHeight = 0;
    const sizeSky = () => {
      if (!gl) return;
      const ratio = MAX_RATIO * control.scale;
      canvas.width = Math.max(2, Math.round(skyWidth * ratio));
      canvas.height = Math.max(2, Math.round(skyHeight * ratio));
    };
    const layout = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      wide = vw >= 760;
      centreY = wide ? 0.5 : 0.56;
      header =
        Number.parseFloat(
          getComputedStyle(host).getPropertyValue("--header"),
        ) || 64;
      plates = pieceRefs.current.map((element) => ({
        w: element?.offsetWidth ?? 0,
        h: element?.offsetHeight ?? 0,
        light:
          element?.querySelector<HTMLElement>(".voyage-plate-light") ?? null,
        pops: element?.querySelector<HTMLElement>(".voyage-pops") ?? null,
        out: "",
      }));
      top = host.getBoundingClientRect().top + window.scrollY;
      travel = Math.max(1, host.offsetHeight - vh);
      skyWidth = canvas.clientWidth;
      skyHeight = canvas.clientHeight;
      sizeSky();
      if (dust) {
        dust.width = Math.max(2, Math.round(dust.clientWidth * MAX_RATIO));
        dust.height = Math.max(2, Math.round(dust.clientHeight * MAX_RATIO));
      }
    };
    const dust = dustRef.current;
    const dustCtx = dust?.getContext("2d") ?? null;
    layout();

    // Scroll sets the target; what is shown glides toward it.
    let target = 0;
    const rest = createRest(restsOf(CAPTIONS));
    const measure = () => {
      target = rest.scrolled(
        clamp01((window.scrollY - top) / travel),
        performance.now(),
      );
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

    // The camera's view trails its path like something dragged on a line:
    // pulled up, the view lags and the hole slides down the screen, then it
    // catches up and settles with a slight overshoot. The hole is still; you
    // are the one being moved. (A spring on the view direction.)
    let base: Camera = cameraAt(shown);
    let view: Camera = base;
    // Where the camera was a moment ago, for the stars' trails (trail.ts).
    const shots: Shot[] = [];
    let lagForward: Vec3 = base.forward;
    let lagSpeed: Vec3 = [0, 0, 0];
    const STIFFNESS = 38;
    const DAMPING = 2 * 0.5 * Math.sqrt(STIFFNESS);
    const trail = (dt: number) => {
      const steps = Math.max(1, Math.ceil(dt * 240));
      const h = dt / steps;
      const target = base.forward;
      for (let i = 0; i < steps; i += 1) {
        let [fx, fy, fz] = lagForward;
        let [wx, wy, wz] = lagSpeed;
        wx += (STIFFNESS * (target[0] - fx) - DAMPING * wx) * h;
        wy += (STIFFNESS * (target[1] - fy) - DAMPING * wy) * h;
        wz += (STIFFNESS * (target[2] - fz) - DAMPING * wz) * h;
        fx += wx * h;
        fy += wy * h;
        fz += wz * h;
        const n = Math.hypot(fx, fy, fz) || 1;
        fx /= n;
        fy /= n;
        fz /= n;
        // Keep the turning speed square to the view.
        const along = wx * fx + wy * fy + wz * fz;
        lagForward = [fx, fy, fz];
        lagSpeed = [wx - along * fx, wy - along * fy, wz - along * fz];
      }
      // Never so far behind that the hole leaves the screen. The opening
      // dashes look ahead by themselves already, so they trail less.
      const leash = shown < HOLDS[1]![0] ? 0.3 : 0.7;
      const most = Math.atan(base.tanHalf * leash);
      const cos =
        target[0] * lagForward[0] +
        target[1] * lagForward[1] +
        target[2] * lagForward[2];
      const angle = Math.acos(Math.min(1, Math.max(-1, cos)));
      if (angle > most) {
        const k = 1 - most / angle;
        const pulled: Vec3 = [
          lagForward[0] + (target[0] - lagForward[0]) * k,
          lagForward[1] + (target[1] - lagForward[1]) * k,
          lagForward[2] + (target[2] - lagForward[2]) * k,
        ];
        const n = Math.hypot(...pulled) || 1;
        lagForward = [pulled[0] / n, pulled[1] / n, pulled[2] / n];
        lagSpeed = [lagSpeed[0] * 0.5, lagSpeed[1] * 0.5, lagSpeed[2] * 0.5];
      }
      const gap = Math.hypot(
        target[0] - lagForward[0],
        target[1] - lagForward[1],
        target[2] - lagForward[2],
      );
      const speed = Math.hypot(...lagSpeed);
      // Settled: snap to the path.
      if (gap < 0.0004 && speed < 0.002) {
        lagForward = target;
        lagSpeed = [0, 0, 0];
      }
      // Busy (draw every frame) only while the lag is big enough to see; the
      // slow idle drift trails by a hair and draws at the resting rate.
      // (That drift alone turns the view at DRIFT, 0.035 radians a second.)
      return gap > 0.008 || speed > 0.06;
    };

    const paint = (progress: number) => {
      const [holeX, holeY] = view.hole;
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
        headRef.current.style.opacity = clamp01(1 - progress * 22).toFixed(3);
      const lite = liteRef.current;
      if (lite && !gl) {
        // The stills crossfade stop to stop, drifting closer as you fall;
        // at the end the shadow swallows the screen.
        lite.style.setProperty("--fall", progress.toFixed(4));
        lite.style.setProperty(
          "--dive",
          clamp01(
            (progress - CAPTIONS[CAPTIONS.length - 1]!.from) / 0.09,
          ).toFixed(4),
        );
        const stop = stopsAt(progress);
        const frames = lite.querySelectorAll<HTMLElement>(".voyage-lite-still");
        const last = frames.length - 1;
        frames.forEach((frame, index) => {
          const weight =
            (Math.min(stop.a, last) === index ? 1 - stop.mix : 0) +
            (Math.min(stop.b, last) === index ? stop.mix : 0);
          frame.style.opacity = weight.toFixed(3);
        });
      }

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
        // The moment a piece breaks out: a flash on the photon ring, a tap
        // on phones that can, and a chime if the sound is on.
        if (out > 0.98 && !leaving && !flashed.has(index)) {
          flashed.add(index);
          flash = 1;
          flares.strike(time);
          if (haptic) navigator.vibrate?.(12);
          bell(index, index % 2 ? 0.45 : -0.45);
        } else if (out < 0.3) flashed.delete(index);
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
        element.style.opacity = clamp01(out * 3).toFixed(3);
        element.style.visibility = out > 0.002 ? "visible" : "hidden";
        // The plate is the disk's light, condensed: it leaves the hole as a
        // bead of pure light, the card surfaces as the light drains back
        // toward the hole, and on the way in the light floods over it again.
        if (size.light) {
          const t = clamp01((out - 0.42) / 0.55);
          const glow = 1 - t * t * (3 - 2 * t);
          const shift = ((glow - 1) * 100).toFixed(1);
          size.light.style.transform = wide
            ? `translate3d(${shift}%, 0, 0)`
            : `translate3d(0, ${(-Number(shift)).toFixed(1)}%, 0)`;
          size.light.style.opacity = Math.min(1, glow * 1.4).toFixed(3);
        }
        element.style.pointerEvents = out > 0.9 ? "auto" : "none";
        // The cut-outs round the card ride the same climb (VoyagePlate). Set
        // on their own box, and only when it changes: a custom property
        // restyles everything under where it is set.
        const outKey = `${out.toFixed(3)} ${leaving ? 1 : 0}`;
        if (size.pops && size.out !== outKey) {
          size.out = outKey;
          size.pops.style.setProperty("--out", out.toFixed(3));
          size.pops.style.setProperty("--leave", leaving ? "1" : "0");
          // Below out = 1/6 they are fully transparent (crew.css): hold
          // their float still until they can be seen again.
          if (out <= 1 / 6) size.pops.dataset.paused = "";
          else delete size.pops.dataset.paused;
        }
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

    // Each stop's disk colour and sky word: the five prints, then the
    // horizon in the hole's own gold, lettered CREW.
    const stops = piecesRef.current.slice(0, CAPTIONS.length - 1);
    const looks = stopLooks(
      stops.map((piece) => piece.editorial.tint),
      CAPTIONS.length,
    );
    // Time spent at each viewpoint while its piece is out: "your" horizon
    // is the piece whose colour you chose last, else the one you stayed at.
    const dwell = HOLDS.map(() => 0);
    const outFor: number[] = [];
    const yours = () => {
      const chosen = stops.findIndex(
        (piece) => piece.editorial.slug === voyageLastChoice.slug,
      );
      if (chosen >= 0) return chosen;
      let best = 0;
      dwell.forEach((seconds, index) => {
        if (seconds > dwell[best]!) best = index;
      });
      return Math.min(best, Math.max(0, stops.length - 1));
    };
    posterJob.current = async () => {
      const index = yours();
      const piece = stops[index];
      if (!piece) return null;
      posterSlug.current = piece.editorial.slug;
      let sky: HTMLCanvasElement | string =
        `/images/voyage/stop-${index + 1}-portrait.webp`;
      if (gl && !gl.gl.isContextLost() && words) {
        // Borrow the flight's renderer for one 4:5 frame, then give it back.
        const { width, height } = canvas;
        canvas.width = POSTER.width;
        canvas.height = POSTER.height;
        drawStop(gl, looks[index]!, index, {
          width: POSTER.width,
          height: POSTER.height,
          centreY: 0.44,
          zoom: 0.74,
        });
        const copy = document.createElement("canvas");
        copy.width = POSTER.width;
        copy.height = POSTER.height;
        copy.getContext("2d")?.drawImage(canvas, 0, 0);
        canvas.width = width;
        canvas.height = height;
        dirty = true;
        draw();
        sky = copy;
      }
      return posterOf(piece, sky);
    };
    const wordRow = (stop: number) =>
      stop < stops.length ? stop : stops.length;
    let words: HTMLCanvasElement | null = null;
    let disposed = false;
    void paintSkyWords([
      ...stops.map((piece) => piece.editorial.title),
      "CREW",
    ]).then((painted) => {
      if (disposed || !painted) return;
      words = painted;
      if (gl) setSkyWords(gl, painted);
      dirty = true;
    });
    const flashed = new Set<number>();
    const flares = createFlares(9);
    let flash = 0;
    let tension = 0;
    const haptic =
      coarse && typeof navigator !== "undefined" && "vibrate" in navigator;
    let time = 0;
    let lastNow = performance.now();
    let lastPainted = Number.NaN;
    let sinceDraw = 0;
    let refreshMs = 16.7;
    let drewLast = false;
    let lastChange = 0;
    let dirty = true;
    let raf = 0;
    let onscreen = false;

    // Looking around: a drag turns the camera about the hole (yaw keeps,
    // pitch eases back to the path when let go) and it coasts on release.
    // Resting, the view drifts slowly round.
    const steer: Steer = { yaw: 0, pitch: 0 };
    let yawSpeed = 0;
    let pitchSpeed = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lastMoveAt = 0;
    const DRIFT = 2; // degrees a second

    const draw = () => {
      if (!gl || gl.gl.isContextLost()) return;
      const at = stopsAt(shown);
      const from = looks[at.a]!;
      const to = looks[at.b]!;
      const { then, stretch } = openShutter(
        shots,
        view,
        performance.now() / 1000,
      );
      drawVoyage(gl, {
        width: canvas.width,
        height: canvas.height,
        pixel: canvas.height / Math.max(1, vh),
        unit: unitOf(vw, vh) * (canvas.height / Math.max(1, vh)),
        centreY,
        stepScale: Math.min(MAX_STEP, STEP_SCALE * (1 + 0.4 * relief)),
        camera: view,
        time,
        // Through the horizon, then the dark closes as the way out opens.
        fade: clamp01((shown - 0.94) / 0.015) ** 1.5,
        hot: mix3(from.hot, to.hot, at.mix),
        warm: mix3(from.warm, to.warm, at.mix),
        words: {
          a: wordRow(at.a),
          b: wordRow(at.b),
          mix: at.mix,
          // In as the flight starts; the fall to black takes it out.
          alpha: clamp01(shown / 0.03),
          tint: mix3(from.word, to.word, at.mix),
          rows: WORD_ROWS,
        },
        tension,
        flash,
        flare: flares.at(time),
        turn: turnBetween(then, view, stretch),
        motion: motionAt(shown, steer),
      });
      if (dust && dustCtx)
        drawDust(dustCtx, view, then, {
          stretch,
          width: dust.width,
          height: dust.height,
          unit: unitOf(vw, vh) * (dust.height / Math.max(1, vh)),
          centreY,
          fade: clamp01((shown - 0.94) / 0.015) ** 1.5,
        });
    };

    /** Too slow even at the lowest resolution. Someone reading this one stop
     *  at a time must never see the hole turn into a picture, so it stays
     *  live and only costs less: longer steps along each ray first, then
     *  every other frame. Sharp again once the machine has had a rest. */
    const easeOff = (now: number) => {
      relief = Math.min(2, relief + 1);
      reliefTimes += 1;
      reliefUntil =
        now + Math.min(RELIEF_MAX_MS, RELIEF_MS * 2 ** (reliefTimes - 1));
      dirty = true;
    };
    /** Change over from the stills to the live view. */
    const show = (ready: VoyageGl) => {
      gl = ready;
      delete host.dataset.stills;
      if (words) setSkyWords(gl, words);
      // Shown first, so layout can size the canvas (it measures it); the
      // canvas fades in over the stills (crew.css).
      host.dataset.mode = "webgl";
      layout();
      draw();
      dirty = true;
    };

    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      const rawMs = now - lastNow;
      const dt = Math.min(0.1, Math.max(0, rawMs / 1000));
      lastNow = now;
      const budget = getSceneBudget("viewer");
      if (budget.animate) time += dt;
      const holding = HOLDS.findIndex(
        ([from, to]) => shown >= from && shown <= to,
      );
      if (holding >= 0) dwell[holding]! += dt;
      // Seen, honestly: a piece counts once it has been fully out of the
      // hole for a moment, not when the flight sweeps past it.
      CAPTIONS.forEach((caption, index) => {
        const slug = stops[index]?.editorial.slug;
        if (!slug) return;
        const { out, leaving } = emergence(shown, caption);
        if (out > 0.98 && !leaving) {
          outFor[index] = (outFor[index] ?? 0) + dt;
          if (outFor[index]! >= 0.6) markSeen.current(slug);
        } else outFor[index] = 0;
      });

      // Stopped between two arts: carry on to one of them (rest.ts).
      target = rest.settled(now);
      // Glide: about a sixth of a second to catch up with the wheel.
      shown += (target - shown) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - shown) < 0.00005) shown = target;
      tension = tensionAt(shown) * (1 - flash);
      // Coast after a drag; pitch eases home; a slow drift while resting.
      let steering = false;
      if (!dragging) {
        if (Math.abs(yawSpeed) > 0.5 || Math.abs(pitchSpeed) > 0.5) {
          steer.yaw += yawSpeed * dt;
          steer.pitch += pitchSpeed * dt;
          const decay = Math.exp(-dt * 3);
          yawSpeed *= decay;
          pitchSpeed *= decay;
          steering = true;
        } else {
          yawSpeed = 0;
          pitchSpeed = 0;
        }
        if (Math.abs(steer.pitch) > 0.05) {
          steer.pitch *= Math.exp(-dt * 1.4);
          steering = true;
        } else steer.pitch = 0;
        if (budget.animate) steer.yaw += DRIFT * dt;
      } else steering = true;
      flash = flash > 0.002 ? flash * Math.exp(-dt * 3.2) : 0;
      hear("flight", {
        near: 0.38 + 0.62 * shown,
        tension,
        inside: Math.max(0, shown - 0.94) * 6,
      });
      base = cameraAt(shown, steer);
      const trailing = trail(dt);
      view = lagForward === base.forward ? base : aim(base, lagForward);
      const moving =
        dirty ||
        steering ||
        trailing ||
        flash > 0 ||
        Math.abs(shown - lastPainted) > 0.00001;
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
      if (relief && now > reliefUntil) {
        relief = 0;
        dirty = true;
      }
      const every = moving
        ? Math.max(1, relief)
        : budget.animate
          ? Math.max(1, Math.round(1000 / budget.fps / refreshMs))
          : Number.POSITIVE_INFINITY;
      if (++sinceDraw < every) {
        drewLast = false;
        // Resting: frames aren't back to back, so nothing measures the GPU.
        // Win back sharpness a step at a time; if it is too much, the next
        // flight measures that and steps down again.
        if (now - lastChange > 3000 && control.raise()) {
          lastChange = now;
          sizeSky();
          dirty = true;
        }
        return;
      }
      // Dynamic resolution from back-to-back frame times (adapt.ts).
      if (drewLast) {
        const decision = control.observe(rawMs, 1000 / 60);
        if (decision === "give-up") {
          easeOff(now);
        } else if (decision) {
          lastChange = now;
          sizeSky();
        }
      }
      draw();
      sinceDraw = 0;
      drewLast = true;
      dirty = false;
    };

    const sync = () => {
      const run = onscreen && !document.hidden && !isCovered();
      if (!run) hear("flight", null);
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
            // Really on screen, not just touching it: the flight starts right
            // under the hero, and drawn there it took most of the GPU from
            // the hole people were looking at.
            { rootMargin: "-2px" },
          );
    if (visibility) visibility.observe(host);
    else onscreen = true;
    paint(shown);
    draw();
    sync();

    const onScroll = () => measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", sync);
    // Under a world or the guide, it rests.
    const uncovered = subscribeGraphics(sync);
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
    // The graphics context was taken away (the driver reset, the phone was
    // short of memory): the stills at once, instead of an empty sky, and
    // everything built again when it is given back.
    const onLost = (event: Event) => {
      event.preventDefault();
      if (disposed) return;
      gl = null;
      host.dataset.stills = "lost";
      host.dataset.mode = "lite";
      dirty = true;
    };
    const onRestored = () => {
      if (!disposed && live) warm();
    };

    // Warm-up: compile the shader off the main thread (or in idle time), then
    // show the live view in place of the stills.
    let idle = 0;
    let coolPaint = () => {};
    const warm = () => {
      void createVoyageGlAsync(canvas, { lite }).then((ready) => {
        if (disposed) {
          disposeVoyageGl(ready);
          return;
        }
        if (!ready) {
          if (host.dataset.stills !== "lost") host.dataset.stills = "no-webgl";
          return;
        }
        show(ready);
        // Not once the flight is under way: the cards are painting already.
        if (shown < 0.01) coolPaint = warmPaint(host);
      });
    };
    if (live) {
      if (typeof window.requestIdleCallback === "function")
        idle = window.requestIdleCallback(warm, { timeout: 2000 });
      else idle = window.setTimeout(warm, 300);
    }
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    // Drag anywhere on the stage that isn't a control. Touch turns sideways
    // only (touch-action: pan-y keeps vertical swipes scrolling the page).
    const stage = host.querySelector<HTMLElement>(".voyage-stage");
    const onDown = (event: PointerEvent) => {
      if (!gl || event.button !== 0) return;
      if (
        (event.target as Element).closest(
          "a, button, input, label, .voyage-plate",
        )
      )
        return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      lastMoveAt = event.timeStamp;
      yawSpeed = 0;
      pitchSpeed = 0;
      stage?.setPointerCapture(event.pointerId);
      host.dataset.dragging = "";
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.pointerType === "touch" ? 0 : event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      // About a half turn across the screen's width.
      const perPixel = 180 / Math.max(320, vw);
      const yaw = -dx * perPixel;
      const pitch = -dy * perPixel;
      steer.yaw += yaw;
      steer.pitch = Math.max(-70, Math.min(70, steer.pitch + pitch));
      const seconds = Math.max(0.008, (event.timeStamp - lastMoveAt) / 1000);
      lastMoveAt = event.timeStamp;
      yawSpeed = yawSpeed * 0.6 + (yaw / seconds) * 0.4;
      pitchSpeed = pitchSpeed * 0.6 + (pitch / seconds) * 0.4;
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      // A pause before letting go means no coast.
      if (event.timeStamp - lastMoveAt > 90) {
        yawSpeed = 0;
        pitchSpeed = 0;
      }
      yawSpeed = Math.max(-240, Math.min(240, yawSpeed));
      pitchSpeed = Math.max(-160, Math.min(160, pitchSpeed));
      delete host.dataset.dragging;
    };
    stage?.addEventListener("pointerdown", onDown);
    stage?.addEventListener("pointermove", onMove);
    stage?.addEventListener("pointerup", onUp);
    stage?.addEventListener("pointercancel", onUp);
    // Pointing at a piece (or tabbing to it) flares the photon ring, the
    // way hovering a piece in the shop sets off a supernova behind it.
    const flare = () => {
      flash = Math.max(flash, 0.55);
    };
    const flarePlates = pieceRefs.current.filter(
      (element): element is HTMLElement => element !== null,
    );
    for (const plate of flarePlates) {
      plate.addEventListener("pointerenter", flare);
      plate.addEventListener("focusin", flare);
    }

    return () => {
      for (const plate of flarePlates) {
        plate.removeEventListener("pointerenter", flare);
        plate.removeEventListener("focusin", flare);
      }
      if (raf) window.cancelAnimationFrame(raf);
      visibility?.disconnect();
      resize?.disconnect();
      window.removeEventListener("scroll", onScroll);
      hear("flight", null);
      uncovered();
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      stage?.removeEventListener("pointerdown", onDown);
      stage?.removeEventListener("pointermove", onMove);
      stage?.removeEventListener("pointerup", onUp);
      stage?.removeEventListener("pointercancel", onUp);
      disposed = true;
      coolPaint();
      if (typeof window.cancelIdleCallback === "function")
        window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      posterJob.current = null;
      disposeVoyageGl(gl);
      gl = null;
      flyTo.current = null;
      delete host.dataset.live;
      delete host.dataset.quality;
    };
  }, []);

  const seenCount = pieces
    .slice(0, CAPTIONS.length - 1)
    .filter((piece) => seen.includes(piece.editorial.slug)).length;

  return (
    <section
      ref={section}
      id="voyage"
      className="voyage"
      aria-labelledby="voyage-title"
    >
      <div className="voyage-stage">
        <canvas ref={canvasRef} className="voyage-canvas" aria-hidden="true" />
        <canvas ref={dustRef} className="voyage-dust" aria-hidden="true" />
        <div ref={liteRef} className="voyage-lite" aria-hidden="true">
          {stills &&
            [1, 2, 3, 4, 5].map((stop) => (
              <picture key={stop} className="voyage-lite-still">
                <source
                  media="(max-width: 759px)"
                  srcSet={`/images/voyage/stop-${stop}-portrait.webp`}
                />
                <img
                  src={`/images/voyage/stop-${stop}-landscape.webp`}
                  alt=""
                  decoding="async"
                />
              </picture>
            ))}
          <span className="voyage-lite-shadow" />
        </div>
        <header ref={headRef} className="voyage-head">
          <h2 id="voyage-title">Fall in</h2>
          <p className="voyage-hint">
            Scroll to fly around the black hole.
            <span className="voyage-hint-drag"> Drag to look around.</span>
          </p>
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
          {CAPTIONS.map((caption, index) => {
            const horizon = index === CAPTIONS.length - 1;
            // Each stop speaks for its piece: the print's world and the line
            // printed on the garment. The horizon offers the way through.
            const piece = horizon ? undefined : pieces[index];
            const choices = horizon ? pieces.slice(0, CAPTIONS.length - 1) : [];
            return (
              <div
                key={caption.title}
                ref={(element) => {
                  captionRefs.current[index] = element;
                }}
                className={`voyage-caption${horizon ? " voyage-caption--horizon" : ""}`}
              >
                <h3>{piece ? piece.editorial.world : caption.title}</h3>
                <p>
                  {piece
                    ? piece.editorial.line
                    : choices.length > 0
                      ? "Past this line nothing comes back. Choose the world you fall into."
                      : caption.text}
                </p>
                {piece && (
                  <Link
                    className="link voyage-enter"
                    to={`/shop/${piece.editorial.slug}#world`}
                  >
                    Enter its world
                  </Link>
                )}
                {choices.length > 0 && (
                  <ul className="voyage-fall">
                    {choices.map((choice) => (
                      <li key={choice.editorial.slug}>
                        <a
                          href={`/shop/${choice.editorial.slug}`}
                          onClick={fallInto(choice.editorial.slug)}
                          style={
                            {
                              "--tint": choice.editorial.tint,
                            } as React.CSSProperties
                          }
                        >
                          <span
                            className="voyage-fall-dot"
                            aria-hidden="true"
                          />
                          {choice.editorial.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {choices.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--light voyage-carry"
                    onPointerEnter={readyToCarry}
                    onClick={() =>
                      carryMe({
                        x: holeOnScreen.x || innerWidth / 2,
                        y: holeOnScreen.y || innerHeight / 2,
                      })
                    }
                  >
                    Carry me through all five
                  </button>
                )}
                {choices.length > 0 && seenCount > 0 && (
                  <p className="voyage-seen">
                    {seenCount >= choices.length ? (
                      <>
                        All five seen.{" "}
                        <Link to="/looks">See them together in the lineup</Link>
                      </>
                    ) : (
                      `You've seen ${seenCount} of ${choices.length}. The rail can take you back.`
                    )}
                  </p>
                )}
                {choices.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--line voyage-save"
                    onClick={() => void savePoster()}
                    disabled={poster === "working"}
                    aria-live="polite"
                  >
                    {poster === "working"
                      ? "Drawing your horizon…"
                      : poster === "shared"
                        ? "Shared"
                        : poster === "saved"
                          ? "Saved to your downloads"
                          : poster === "failed"
                            ? "Couldn't draw it. Try again"
                            : "Save your horizon"}
                  </button>
                )}
              </div>
            );
          })}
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
                      data-seen={
                        seen.includes(piece.editorial.slug) ? "" : undefined
                      }
                      style={
                        {
                          "--tint": piece.editorial.tint,
                        } as React.CSSProperties
                      }
                    >
                      <span className="voyage-rail-dot" aria-hidden="true" />
                      <span className="voyage-rail-name">
                        {piece.editorial.title}
                        {seen.includes(piece.editorial.slug) && (
                          <span className="visually-hidden"> (seen)</span>
                        )}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              className="voyage-sound"
              aria-pressed={sound}
              onClick={toggleSound}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M3 7h3l4-3v10l-4-3H3z" fill="currentColor" />
                {sound ? (
                  <path
                    d="M12.5 6.5a3.5 3.5 0 0 1 0 5M14.5 4.5a6.5 6.5 0 0 1 0 9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M12.5 7l4 4m0-4l-4 4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span className="voyage-sound-label">Sound</span>
            </button>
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
