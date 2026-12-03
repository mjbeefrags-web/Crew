import type { CSSProperties } from "react";
import { SacredSigil } from "./SacredSigil";
import { psychedelicPieces } from "../data/psychedelic";

/**
 * V2 room — the v1 room, brought back into v2 as light rather than machinery.
 *
 * The same mood colours, the same sacred geometry, the same glow behind the
 * product, but drawn with gradients. No canvas and no shader: the v2 route
 * stays canvas-free so the page never wakes the GPU the way v1 did.
 * Decorative, `aria-hidden`, never blocks shopping.
 */
export function V2Room() {
  const mood = {
    a: psychedelicPieces[0]?.accent ?? "#c9ef68",
    b: psychedelicPieces[1]?.accent ?? "#68a8ef",
    c: psychedelicPieces[2]?.accent ?? "#e8d28c",
  };

  return (
    <div
      className="v2-room-layer"
      aria-hidden="true"
      style={
        {
          "--mood-a": mood.a,
          "--mood-b": mood.b,
          "--mood-c": mood.c,
        } as CSSProperties
      }
    >
      <div className="v2-room-field" />
      <div className="v2-room-geometry">
        <SacredSigil variant="iris" />
      </div>
    </div>
  );
}
