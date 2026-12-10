import { useEffect, useRef, useState } from "react";
import { useScenePause } from "../lib/useScenePause";

/**
 * Small interaction tricks for the About page. Each is decorative: the words
 * and links underneath carry the content, and every trick switches itself
 * off for coarse pointers or reduced motion.
 */

function pointerTricksAllowed() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return (
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Text whose letters jump when the pointer touches them. Screen readers get
 * the plain text; the letters are aria-hidden.
 */
export function Wobble({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span className="wobble" aria-hidden="true">
        {words.map((word, w) =>
          /^\s+$/.test(word) ? (
            " "
          ) : (
            <span key={w} className="wobble-word">
              {[...word].map((letter, i) => (
                <span key={i} className="wobble-letter">
                  {letter}
                </span>
              ))}
            </span>
          ),
        )}
      </span>
    </>
  );
}

/**
 * A plate that tilts toward the pointer in 3D, with a glare that follows it.
 * Writes --rx, --ry (degrees) and --gx, --gy (percent) on the element.
 */
export function TiltPlate({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !pointerTricksAllowed()) return undefined;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = element.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width;
        const y = (event.clientY - box.top) / box.height;
        element.style.setProperty("--ry", `${((x - 0.5) * 14).toFixed(2)}deg`);
        element.style.setProperty("--rx", `${((0.5 - y) * 12).toFixed(2)}deg`);
        element.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
        element.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
        element.dataset.tilt = "";
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      element.style.setProperty("--rx", "0deg");
      element.style.setProperty("--ry", "0deg");
      delete element.dataset.tilt;
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <figure ref={ref} className={`tilt ${className}`}>
      {children}
    </figure>
  );
}

/**
 * A band of words sliding sideways forever; scrolling pushes it faster (in
 * the direction you scroll), then it eases back to its cruising speed.
 */
export function Marquee({ items }: { items: readonly string[] }) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = track.current;
    if (
      !element ||
      typeof element.getAnimations !== "function" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return undefined;
    let last = window.scrollY;
    let boost = 0;
    let frame = 0;
    const tick = () => {
      const now = window.scrollY;
      boost += (now - last) * 0.08;
      last = now;
      boost *= 0.9;
      const rate = 1 + Math.max(-6, Math.min(6, boost));
      for (const animation of element.getAnimations())
        animation.playbackRate = Math.abs(rate) < 0.2 ? 0.2 : rate;
      frame = Math.abs(boost) > 0.01 ? requestAnimationFrame(tick) : 0;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  const root = useRef<HTMLDivElement>(null);
  useScenePause(root);
  const run = items.join("  ✦  ") + "  ✦  ";
  return (
    <div ref={root} className="marquee" aria-hidden="true">
      <div ref={track} className="marquee-track">
        <span>{run}</span>
        <span>{run}</span>
      </div>
    </div>
  );
}

/**
 * A picture that trails the pointer while it is over a list, showing
 * whichever item the pointer is on. Returns the floating element and the
 * props to spread on the list and on each item.
 */
export function useCursorPreview() {
  const [src, setSrc] = useState<string | null>(null);
  const float = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const shown = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const enabled = useRef(false);

  useEffect(() => {
    enabled.current = pointerTricksAllowed();
    return () => cancelAnimationFrame(frame.current);
  }, []);

  const animate = () => {
    const element = float.current;
    if (!element) return;
    const dx = target.current.x - shown.current.x;
    const dy = target.current.y - shown.current.y;
    shown.current.x += dx * 0.18;
    shown.current.y += dy * 0.18;
    const lean = Math.max(-14, Math.min(14, dx * 0.12));
    element.style.transform = `translate3d(${shown.current.x}px, ${shown.current.y}px, 0) rotate(${lean}deg)`;
    frame.current =
      Math.abs(dx) + Math.abs(dy) > 0.3 ? requestAnimationFrame(animate) : 0;
  };

  const list = {
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (!enabled.current) return;
      const box = event.currentTarget.getBoundingClientRect();
      target.current = {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
      };
      if (!frame.current) frame.current = requestAnimationFrame(animate);
    },
    onPointerLeave: () => setSrc(null),
  };
  const item = (image: string) => ({
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
      if (!enabled.current) return;
      if (src === null) {
        // Appear where the pointer is, not where it last left.
        const box = event.currentTarget
          .closest("[data-preview-host]")
          ?.getBoundingClientRect();
        if (box) {
          shown.current = {
            x: event.clientX - box.left,
            y: event.clientY - box.top,
          };
          target.current = { ...shown.current };
        }
      }
      setSrc(image);
    },
  });
  const preview = (
    <div
      ref={float}
      className="cursor-preview"
      data-on={src ? "" : undefined}
      aria-hidden="true"
    >
      {src && <img src={src} alt="" width={420} height={590} />}
    </div>
  );
  return { list, item, preview };
}
