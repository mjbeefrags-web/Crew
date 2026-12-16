import { useRef, useState } from "react";
import type { Editorial } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { Dialog } from "../ui/Dialog";
import { WorldSky } from "../ui/WorldSky";
import { JOURNEY, worldOf } from "../world/scene";
import { WorldCanvas, type Journey } from "../world/WorldCanvas";

type Place = "print" | "inside" | "hole";
const placeAt = (travel: number): Place =>
  travel < 0.7 ? "print" : travel < JOURNEY - 1.6 ? "inside" : "hole";

/**
 * A piece's world, built from its own print. It opens on the print as it is
 * on the garment, then goes through it: the objects drawn there stand in
 * depth, and the pattern behind them carries on all the way to the CREW
 * black hole. Opened from the product page, closed with Esc or the close
 * button; choosing a size is always one press away.
 *
 * Without WebGL it is the print lensed round the black hole, as before.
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
  const id = worldOf(editorial.slug);
  const [flat, setFlat] = useState(!id);
  const [place, setPlace] = useState<Place>("print");
  const journey = useRef<Journey | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);

  // Every frame: straight to the slider, through React only on arrival.
  const onTravel = (travel: number) => {
    const input = slider.current;
    const value = String(Math.round((travel / JOURNEY) * 100));
    if (input && input.value !== value) input.value = value;
    setPlace(placeAt(travel));
  };

  return (
    <Dialog
      open
      onClose={onClose}
      label={`${editorial.world}, the world of ${editorial.title}`}
      variant="full"
      closeLabel="Close world"
    >
      <div
        className="world"
        data-place={place}
        style={{ ["--tint" as string]: editorial.tint }}
      >
        {flat || !id ? (
          <>
            <Horizon
              className="world-canvas"
              backdrop={{ kind: "art", src: editorial.artwork }}
              placement={{ wide: [0.5, 0.5], narrow: [0.5, 0.42], size: 0.5 }}
              tint={editorial.tint}
              pointer
            />
            <WorldSky tint={editorial.tint} />
          </>
        ) : (
          <WorldCanvas
            id={id}
            journey={journey}
            onTravel={onTravel}
            onFail={() => setFlat(true)}
          />
        )}
        <div className="world-copy">
          <div className="world-words">
            <p className="world-name">{editorial.world}</p>
            <h2>{editorial.title}</h2>
            <p className="world-line">“{editorial.line}”</p>
          </div>
          {!flat && (
            <label className="world-journey">
              <span>Scroll or drag to travel</span>
              <input
                ref={slider}
                type="range"
                min={0}
                max={100}
                defaultValue={0}
                aria-label="Travel through the world"
                aria-valuetext={
                  {
                    print: "In front of the print",
                    inside: `Inside ${editorial.world}`,
                    hole: "At the black hole",
                  }[place]
                }
                onChange={(event) =>
                  journey.current?.go(
                    (Number(event.currentTarget.value) / 100) * JOURNEY,
                  )
                }
              />
            </label>
          )}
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
