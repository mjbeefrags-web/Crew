import { Orbiting } from "./Orbiting";

/**
 * An empty page's black hole: a tilted disk of light turning round the
 * shadow, lensed over its top, with things out of the prints in orbit where
 * the pieces would be. Touch one and it falls in (ui/Orbiting.tsx). The hole
 * is pure CSS (crew.css, s33); all of it is still for reduced motion.
 */
export function EmptyHole({
  things = ["cassette", "eye", "clock", "keyhole", "tv-bars"],
}: {
  things?: readonly string[];
}) {
  return (
    <Orbiting className="empty-hole" things={things} catchable>
      <span className="empty-hole-core">
        <span className="empty-hole-disk" />
        <span className="empty-hole-shadow" />
        <span className="empty-hole-lens" />
      </span>
    </Orbiting>
  );
}
