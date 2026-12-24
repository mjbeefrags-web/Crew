import { thing } from "../data/things";

/**
 * One object out of the prints, drifting beside a quiet page's words. Touch
 * it and it takes a turn. Decorative: it says nothing the page doesn't.
 */
export function PageThing({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const turn = (event: React.PointerEvent<HTMLImageElement>) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    event.currentTarget.animate?.(
      [
        { transform: "none" },
        { transform: "scale(0.86, 1.1)", offset: 0.15 },
        { transform: "translateY(-14%) rotate(380deg)", offset: 0.75 },
        { transform: "rotate(360deg)" },
      ],
      { duration: 780, easing: "cubic-bezier(0.3, 0.8, 0.3, 1)" },
    );
  };
  return (
    <span className={`page-thing ${className}`} aria-hidden="true">
      <img
        src={thing(name)}
        alt=""
        width={180}
        height={180}
        draggable={false}
        decoding="async"
        onPointerDown={turn}
      />
    </span>
  );
}
