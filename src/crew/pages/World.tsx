import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { editorials, type Editorial } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { Dialog } from "../ui/Dialog";
import { WorldSky } from "../ui/WorldSky";
import { preloadArt } from "../world/artWorld";
import { HINTS, LAWS } from "../world/laws";
import { JOURNEY, worldOf } from "../world/scene";
import { WorldCanvas, type Journey } from "../world/WorldCanvas";

type Place = "print" | "inside" | "hole";
const placeAt = (travel: number): Place =>
  travel < 0.7 ? "print" : travel < JOURNEY - 1.6 ? "inside" : "hole";

/**
 * A piece's world, built from its own print. It opens on the print as it is
 * on the garment, then goes through it: the objects drawn there stand in
 * depth, and the pattern behind them carries on all the way to the CREW
 * black hole. Falling into the hole comes out in front of the next print, so
 * the five worlds are one journey; the dots at the top go straight to any of
 * them. Opened from the product page, closed with Esc or the close button;
 * choosing a size (or the piece you have reached) is always one press away.
 *
 * Without WebGL it is the print lensed round the black hole, as before.
 */
export function World({
  editorial: home,
  onClose,
  onChooseSize,
}: {
  editorial: Editorial;
  onClose: () => void;
  onChooseSize: () => void;
}) {
  const [slug, setSlug] = useState(home.slug);
  const at = Math.max(
    0,
    editorials.findIndex((item) => item.slug === slug),
  );
  const editorial = editorials[at] ?? home;
  const next = editorials[(at + 1) % editorials.length] ?? home;
  const id = worldOf(editorial.slug);
  const [flat, setFlat] = useState(!id);
  // Off every time: a shop never starts making noise by itself.
  const [sound, setSound] = useState(false);
  const [place, setPlace] = useState<Place>("print");
  const journey = useRef<Journey | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);

  const visit = (to: string) => {
    // The way in goes away with the hole: keep the keyboard in the dialog.
    if (document.activeElement?.closest(".world-next"))
      slider.current?.focus({ preventScroll: true });
    if (slider.current) slider.current.value = "0";
    setPlace("print");
    setSlug(to);
  };

  // Every frame: straight to the slider, through React only on arrival.
  const onTravel = (travel: number) => {
    const input = slider.current;
    const value = String(Math.min(100, Math.round((travel / JOURNEY) * 100)));
    if (input && input.value !== value) input.value = value;
    const now = placeAt(travel);
    if (now !== place && now === "inside") preloadArt(next.slug);
    setPlace(now);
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
              key={editorial.slug}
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
            key={id}
            id={id}
            journey={journey}
            sound={sound}
            onTravel={onTravel}
            onThrough={() => visit(next.slug)}
            onFail={() => setFlat(true)}
          />
        )}
        <nav className="world-rail" aria-label="The five worlds">
          <ol>
            {editorials.map((item) => (
              <li key={item.slug}>
                <button
                  type="button"
                  aria-label={item.world}
                  aria-current={item.slug === editorial.slug || undefined}
                  title={item.world}
                  onPointerEnter={() => preloadArt(item.slug)}
                  onClick={() => {
                    if (item.slug !== editorial.slug) visit(item.slug);
                  }}
                />
              </li>
            ))}
          </ol>
        </nav>
        {!flat && (
          <button
            type="button"
            className="world-sound"
            aria-pressed={sound}
            onClick={() => setSound((on) => !on)}
          >
            <span className="world-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Sound {sound ? "on" : "off"}
          </button>
        )}
        {!flat && place === "hole" && (
          <div className="world-next">
            <p>Next world</p>
            <strong>{next.world}</strong>
            <button
              type="button"
              className="btn btn--line"
              onClick={() => journey.current?.fall()}
            >
              Keep falling
              <span className="visually-hidden"> into {next.world}</span>
            </button>
          </div>
        )}
        <div className="world-copy">
          <div className="world-words" aria-live="polite">
            <p className="world-name">{editorial.world}</p>
            <h2>{editorial.title}</h2>
            <p className="world-line">“{editorial.line}”</p>
          </div>
          {!flat && (
            <label className="world-journey">
              <span>
                {place === "inside" && id
                  ? HINTS[LAWS[id]]
                  : "Scroll or drag to travel"}
              </span>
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
          {editorial.slug === home.slug ? (
            <button
              type="button"
              className="btn btn--light"
              onClick={onChooseSize}
            >
              Choose your size
            </button>
          ) : (
            <Link
              className="btn btn--light"
              to={`/shop/${editorial.slug}`}
              onClick={onClose}
            >
              View {editorial.title}
            </Link>
          )}
        </div>
      </div>
    </Dialog>
  );
}
