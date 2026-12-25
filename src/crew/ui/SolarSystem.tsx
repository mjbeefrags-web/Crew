import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { plunge } from "../horizon/plunge";
import { thing } from "../data/things";

export type Body = {
  key: string;
  label: string;
  /** One of the prints' own objects (data/things). */
  thing: string;
  to: string;
  /** How many there really are: the moons, and the number by the name. */
  count?: number;
  /** Not a section but another place: fall into the hole to get there. */
  away?: boolean;
};

const FRONT = Math.PI / 2;
/** Every body has a path of its own, close enough to read as one system. */
const PATHS = [1, 0.9, 1.04, 0.94, 1.08];
const MOST_MOONS = 6;
/** Radians a second, with nothing chosen. */
const DRIFT = 0.07;

/** Kept for the visit, so coming back finds it as it was left. */
let turned = FRONT;

/** How far to turn so the chosen body is in front, the short way round. */
export function turnTo(from: number, index: number, count: number): number {
  const step = (Math.PI * 2) / count;
  const off = FRONT - index * step - from;
  return from + Math.atan2(Math.sin(off), Math.cos(off));
}

/**
 * The account as a system round the black hole: each section is a body with
 * its name under it and a moon for each order, address or saved piece. The
 * one you are in swings round to the front; on the overview they drift, and
 * wait while pointed at. The side menu says all of this in words, so for
 * keyboards and screen readers this is a picture.
 */
export function SolarSystem({
  bodies,
  chosen,
  owned = [],
}: {
  bodies: readonly Body[];
  chosen?: string;
  /** Things out of the prints of the pieces you have, on a path inside. */
  owned?: readonly string[];
}) {
  const root = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const index = bodies.findIndex(({ key }) => key === chosen);
  const at = useRef(index);
  const count = bodies.length;
  const inner = owned.join();

  useEffect(() => {
    at.current = index;
  }, [index]);

  useEffect(() => {
    const element = root.current;
    if (!element) return undefined;
    const planets = [...element.querySelectorAll<HTMLElement>(".solar-body")];
    const bits = [...element.querySelectorAll<HTMLElement>(".solar-bit")];
    const still =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let width = element.clientWidth;
    let speed = 0;
    let time = 0;
    let held = false;
    if (still && at.current >= 0) turned = turnTo(turned, at.current, count);

    const place = () => {
      const across = width * 0.42;
      const deep = Math.max(width * 0.15, 78);
      planets.forEach((planet, i) => {
        const angle = turned + (i * Math.PI * 2) / count;
        const path = PATHS[i % PATHS.length]!;
        const near = Math.sin(angle);
        const x = Math.cos(angle) * across * path;
        const y = near * deep * path;
        const size = 0.84 + near * 0.18;
        planet.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(3)})`;
        planet.style.zIndex = near > 0 ? "3" : "1";
      });
      bits.forEach((bit, i) => {
        const angle = time * 0.45 + (i * Math.PI * 2) / bits.length;
        const near = Math.sin(angle);
        const x = Math.cos(angle) * across * 0.56;
        // Behind the hole: out of sight, as it would be.
        const behind = near < 0 && Math.abs(x) < width * 0.13;
        bit.style.transform = `translate(${x.toFixed(1)}px, ${(near * deep * 0.5).toFixed(1)}px) scale(${(0.8 + near * 0.25).toFixed(3)})`;
        bit.style.opacity = behind ? "0" : "1";
      });
    };
    place();
    if (still) {
      const sizes = new ResizeObserver(() => {
        width = element.clientWidth;
        place();
      });
      sizes.observe(element);
      return () => sizes.disconnect();
    }

    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0, (now - last) / 1000));
      last = now;
      time += dt;
      if (at.current >= 0) {
        // A spring, so a change of mind halfway just bends the swing.
        const to = turnTo(turned, at.current, count);
        speed += ((to - turned) * 34 - speed * 8.4) * dt;
      } else {
        speed += ((held ? 0 : DRIFT) - speed) * Math.min(1, dt * 5);
      }
      turned += speed * dt;
      place();
      frame = requestAnimationFrame(tick);
    };
    const run = (on: boolean) => {
      cancelAnimationFrame(frame);
      if (!on) return;
      width = element.clientWidth;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const hold = () => (held = true);
    const release = () => (held = false);
    element.addEventListener("pointerenter", hold);
    element.addEventListener("pointerleave", release);
    const seen =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry]) =>
            run(Boolean(entry?.isIntersecting)),
          );
    seen?.observe(element);
    const sizes =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => (width = element.clientWidth));
    sizes?.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      seen?.disconnect();
      sizes?.disconnect();
      element.removeEventListener("pointerenter", hold);
      element.removeEventListener("pointerleave", release);
    };
    // `index` matters only without motion, where nothing else moves it.
  }, [count, inner, index]);

  const fallTo = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const box = root.current?.getBoundingClientRect();
    if (!box) return;
    event.preventDefault();
    plunge(
      event.currentTarget,
      { x: box.left + box.width / 2, y: box.top },
      () => void navigate(to),
    );
  };

  // Pressing one mustn't move the keyboard's place into a hidden picture.
  const keepFocus = (event: MouseEvent) => event.preventDefault();

  return (
    <div
      ref={root}
      className="hole-band-things solar"
      aria-hidden="true"
      onMouseDown={keepFocus}
    >
      {bodies.map((body, i) => (
        <i
          key={body.key}
          className="solar-path"
          data-here={body.key === chosen ? "" : undefined}
          style={{ scale: PATHS[i % PATHS.length] }}
        />
      ))}
      <Link className="solar-hole" to="/account" tabIndex={-1}>
        <span>Overview</span>
      </Link>
      {owned.map((name, i) => (
        <img
          key={`${name}-${i}`}
          className="solar-bit"
          src={thing(name)}
          alt=""
          width={30}
          height={30}
          draggable={false}
        />
      ))}
      {bodies.map((body) => (
        <Link
          key={body.key}
          className="solar-body"
          data-here={body.key === chosen ? "" : undefined}
          to={body.to}
          tabIndex={-1}
          draggable={false}
          onClick={body.away ? (event) => fallTo(event, body.to) : undefined}
        >
          <span className="solar-planet">
            <img
              src={thing(body.thing)}
              alt=""
              width={72}
              height={72}
              draggable={false}
            />
            {Boolean(body.count) && (
              <span className="solar-moons">
                {Array.from(
                  { length: Math.min(MOST_MOONS, body.count!) },
                  (_, i) => (
                    <i
                      key={i}
                      style={
                        {
                          "--at": `${(i * 360) / Math.min(MOST_MOONS, body.count!)}deg`,
                        } as CSSProperties
                      }
                    />
                  ),
                )}
              </span>
            )}
          </span>
          <span className="solar-name">
            {body.label}
            {body.count !== undefined && <b>{body.count}</b>}
          </span>
        </Link>
      ))}
    </div>
  );
}
