import {
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { Horizon } from "../horizon/Horizon";
import { SPACE_ONLY } from "../horizon/texture";
import { Orbiting } from "./Orbiting";
import "../styles/hole-band.css";

/** Seconds the disk burns in each piece's colour before the next one. */
const EACH = 4.5;

export type BandPlace = {
  /** The middle of the hole, as parts of the band's sky, and its size. */
  wide: readonly [number, number];
  narrow: readonly [number, number];
  size: number;
};

/** The disk takes on these colours in turn: null for its own light. */
export function useTints(tints: readonly string[]): RefObject<string | null> {
  const feed = useRef<string | null>(null);
  const list = tints.join();
  useEffect(() => {
    const colours = list ? list.split(",") : [];
    let at = 0;
    feed.current = colours[0] ?? null;
    if (colours.length < 2) return undefined;
    const timer = window.setInterval(() => {
      at = (at + 1) % colours.length;
      feed.current = colours[at]!;
    }, EACH * 1000);
    return () => window.clearInterval(timer);
  }, [list]);
  return feed;
}

/**
 * The live black hole across the top of a quiet page, edge to edge, melting
 * into the page's own stars underneath. Things out of the prints that matter
 * here (the ones in the cart, the ones you own) circle it, and its disk burns
 * in those pieces' colours. The page's words sit on it as they are; nothing
 * you read, fill in or press moves.
 */
export function HoleBand({
  place,
  things = [],
  shown = 4,
  tints = [],
  className = "",
  orbit,
  children,
}: {
  /** One object per page, outside the component. */
  place: BandPlace;
  things?: readonly string[];
  shown?: number;
  tints?: readonly string[];
  className?: string;
  /** Drawn round the hole instead of `things`. */
  orbit?: ReactNode;
  children: ReactNode;
}) {
  const feed = useTints(tints);
  return (
    <header
      className={`hole-band ${className}`}
      style={
        {
          "--wide-hx": place.wide[0],
          "--wide-hy": place.wide[1],
          "--narrow-hx": place.narrow[0],
          "--narrow-hy": place.narrow[1],
        } as CSSProperties
      }
    >
      <div className="hole-band-sky">
        <Horizon
          className="hole-band-hole"
          backdrop={SPACE_ONLY}
          placement={place}
          feed={feed}
          pointer
        />
      </div>
      {orbit ??
        (things.length > 0 && (
          <Orbiting
            className="hole-band-things"
            things={things}
            shown={shown}
            speed={0.3}
            catchable
          >
            <span />
          </Orbiting>
        ))}
      <div className="hole-band-body">{children}</div>
    </header>
  );
}
