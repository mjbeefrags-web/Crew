import type { Editorial } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { Dialog } from "../ui/Dialog";
import { WorldSky } from "../ui/WorldSky";

/**
 * A piece's world: its own print, lensed around the CREW black hole and lit
 * in the piece's tint. Opened on demand from the product page, closed with
 * Esc or the close button; never in the way of buying.
 */
export function World({
  editorial,
  onClose,
  onChooseSize,
}: {
  editorial: Editorial;
  onClose: () => void;
  onChooseSize: () => void;
}) {
  return (
    <Dialog
      open
      onClose={onClose}
      label={`${editorial.world}, the world of ${editorial.title}`}
      variant="full"
      closeLabel="Close world"
    >
      <div className="world">
        <Horizon
          className="world-canvas"
          backdrop={{ kind: "art", src: editorial.artwork }}
          placement={{ wide: [0.5, 0.5], narrow: [0.5, 0.42], size: 0.5 }}
          tint={editorial.tint}
          pointer
        />
        <WorldSky tint={editorial.tint} />
        <div
          className="world-copy"
          style={{ ["--tint" as string]: editorial.tint }}
        >
          <p className="world-name">{editorial.world}</p>
          <h2>{editorial.title}</h2>
          <p>“{editorial.line}”</p>
          <button
            type="button"
            className="btn btn--light"
            onClick={onChooseSize}
          >
            Choose your size
          </button>
        </div>
      </div>
    </Dialog>
  );
}
