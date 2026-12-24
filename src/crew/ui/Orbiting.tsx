import { useEffect, useRef, type ReactNode } from "react";
import { thing } from "../data/things";

/** Seconds a thing takes to fall in, and to come back as the next one. */
const FALL = 0.9;
const BACK = 1.1;
const TILT = -0.14;

/**
 * Things out of the prints, circling a hole: smaller and behind it on the
 * far side, larger and in front on the near one. Touch one (if `catchable`)
 * and it is drawn out long and falls in; another takes its place. Decorative:
 * nothing here is needed to use the page. Runs only while on screen, and
 * stands still for reduced motion.
 */
export function Orbiting({
  things,
  shown = 3,
  speed = 0.42,
  catchable = false,
  className,
  children,
}: {
  things: readonly string[];
  /** How many circle at once; the rest wait their turn. */
  shown?: number;
  /** Turns of the nearest thing, in radians a second. */
  speed?: number;
  catchable?: boolean;
  className?: string;
  /** What they circle. */
  children: ReactNode;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const count = Math.min(shown, things.length);
  const names = things.join();

  useEffect(() => {
    const element = root.current;
    if (!element) return undefined;
    const images = [
      ...element.querySelectorAll<HTMLImageElement>(":scope > img"),
    ];
    const list = names.split(",");
    let next = images.length;
    let time = 0;
    const state = images.map((_, index) => ({
      phase: (index / images.length) * Math.PI * 2 + 0.6,
      fell: Number.NEGATIVE_INFINITY,
      swapped: true,
    }));

    let width = element.clientWidth;
    const place = () => {
      images.forEach((image, index) => {
        const its = state[index]!;
        const since = time - its.fell;
        let far = 1;
        let long = 1;
        let seen = 1;
        if (since < FALL) {
          const t = since / FALL;
          far = 1 - t * t;
          long = 1 + 1.6 * t * t;
          seen = Math.min(1, (1 - t) * 4);
          its.phase += t * 0.09;
        } else if (since < FALL + BACK) {
          if (!its.swapped) {
            its.swapped = true;
            image.src = thing(list[next % list.length]!);
            next += 1;
          }
          const t = (since - FALL) / BACK;
          far = 1.35 - 0.35 * (1 - (1 - t) ** 3);
          seen = Math.min(1, t * 2.5);
        }
        const angle = its.phase + time * speed;
        const x = Math.cos(angle) * width * 0.41 * far;
        const y = Math.sin(angle) * width * 0.13 * far;
        const near = Math.sin(angle);
        const size = (0.78 + near * 0.24) * (far < 1 ? 0.35 + 0.65 * far : 1);
        const px = x * Math.cos(TILT) - y * Math.sin(TILT);
        const py = x * Math.sin(TILT) + y * Math.cos(TILT);
        // Falling, it is stretched towards the hole, as things near one are.
        const aim = since < FALL ? Math.atan2(py, px) : 0;
        image.style.transform =
          `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) ` +
          (since < FALL
            ? `rotate(${aim.toFixed(3)}rad) scale(${(size * long).toFixed(3)}, ${(size / long).toFixed(3)}) rotate(${(-aim).toFixed(3)}rad)`
            : `rotate(${(Math.sin(angle * 0.7 + index) * 9).toFixed(1)}deg) scale(${size.toFixed(3)})`);
        image.style.zIndex = near > 0 ? "3" : "1";
        image.style.opacity = seen.toFixed(2);
      });
    };
    place();

    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      time += Math.min(0.05, (now - last) / 1000);
      last = now;
      place();
      frame = requestAnimationFrame(tick);
    };
    const run = (on: boolean) => {
      cancelAnimationFrame(frame);
      if (!on || still?.matches) return;
      width = element.clientWidth;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const drop = (event: Event) => {
      const index = images.indexOf(event.target as HTMLImageElement);
      const its = state[index];
      if (!its || still?.matches || time - its.fell < FALL + BACK) return;
      its.fell = time;
      its.swapped = false;
    };
    if (catchable) element.addEventListener("pointerdown", drop);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry]) =>
            run(Boolean(entry?.isIntersecting)),
          );
    observer?.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      element.removeEventListener("pointerdown", drop);
    };
  }, [names, count, speed, catchable]);

  return (
    <span
      ref={root}
      className={`orbiting${catchable ? " orbiting--catch" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    >
      {things.slice(0, count).map((name, index) => (
        <img
          key={index}
          src={thing(name)}
          alt=""
          width={120}
          height={120}
          draggable={false}
          decoding="async"
        />
      ))}
      {children}
    </span>
  );
}
