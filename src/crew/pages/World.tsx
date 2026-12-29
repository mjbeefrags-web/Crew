import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { editorials, type Editorial } from "../data/editorial";
import { THINGS } from "../data/things";
import type { Crossing } from "../horizon/crossing";
import { Horizon } from "../horizon/Horizon";
import { SPACE_ONLY } from "../horizon/texture";
import { useSound } from "../sound/sound";
import { Dialog } from "../ui/Dialog";
import { Orbiting } from "../ui/Orbiting";
import { WorldSky } from "../ui/WorldSky";
import { preloadArt, printSrc } from "../world/art";
import { HINTS, LAWS } from "../world/laws";
import { createPassage, type Passage } from "../world/passage";
import { DWELL } from "../world/ride";
import { JOURNEY, widthOf, worldOf } from "../world/scene";
import { WorldCanvas, type Journey } from "../world/WorldCanvas";
import "../styles/world.css";

/** Without the live worlds, how long the ride stays with each print. */
const FLAT_MS = 3500;

type Place = "print" | "inside" | "hole";
const placeAt = (travel: number): Place =>
  travel < 0.9 ? "print" : travel < JOURNEY - 1.6 ? "inside" : "hole";

/**
 * A piece's world, built from its own print. It opens on the whole print, as
 * it is on the garment, walks up to it and in through a place drawn in it
 * (world/scene.ts), and there it wakes: the objects drawn there stand in depth,
 * and the pattern behind them carries on all the way to the CREW black hole.
 * Near it, things out of the next print come swinging round, and falling in
 * leads down that print's tunnel (world/passage.ts), where they fly together
 * into the next whole print: the five worlds are one journey. The dots at the
 * top go straight to any of them. Opened from the product page, closed with Esc or the close button;
 * choosing a size (or the piece you have reached) is always one press away.
 *
 * "Carry me" goes through all five by itself, each in time with its own world
 * (world/ride.ts), and stops at the last one's hole. From the home page's hole
 * it starts carrying, out of the crossing's tunnel (horizon/crossing.ts).
 *
 * Without WebGL it is the black hole among the stars, with the print's own
 * things going round it.
 */
export function World({
  editorial: home,
  carry = false,
  crossing = null,
  onClose,
  onChooseSize,
}: {
  editorial: Editorial;
  /** Starts carrying at once. */
  carry?: boolean;
  /** The way in from the black hole, still on screen. */
  crossing?: Crossing | null;
  onClose: () => void;
  /** Opened from its own page, whose sizes are a press away. */
  onChooseSize?: () => void;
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
  const sound = useSound((state) => state.on);
  const toggleSound = useSound((state) => state.toggle);
  // Carried or not, and the worlds this ride has been through so far.
  const [carried, setCarried] = useState(carry);
  const [ridden, setRidden] = useState<readonly string[]>([home.slug]);
  const allRidden = ridden.length >= editorials.length;
  // The way in is still in front of it: it waits.
  const [held, setHeld] = useState(true);
  // Coming out of a tunnel, not in from a page.
  const [tunnel, setTunnel] = useState(Boolean(crossing));
  const [place, setPlace] = useState<Place>("print");
  // The world whose hole is asking "stop here?", before it goes on by itself.
  const [asked, setAsked] = useState("");
  const asking = carried && !allRidden && asked === slug;
  const journey = useRef<Journey | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);

  const toggleCarry = () => {
    if (!carried) setRidden([slug]);
    setAsked("");
    setCarried(!carried);
  };

  // What you go through from one art to the next (world/passage.ts).
  const veil = useRef<HTMLCanvasElement | null>(null);
  const passage = useRef<Passage | null>(null);
  useEffect(() => {
    const made = veil.current && createPassage(veil.current);
    passage.current = made;
    return () => {
      made?.dispose();
      passage.current = null;
    };
  }, []);

  useEffect(() => () => crossing?.cancel(), [crossing]);
  const came = useRef(false);
  /** The world is on screen behind the way in: that can open now. */
  const arrived = () => {
    const first = !came.current;
    came.current = true;
    const through =
      first && crossing ? crossing.arrive() : passage.current?.arrive();
    if (through) void through.then(() => setHeld(false));
    else setHeld(false);
    preloadArt(next.slug);
  };
  const landed = useRef(arrived);
  useEffect(() => {
    landed.current = arrived;
  });
  // Nothing to wait for without the live worlds.
  useEffect(() => {
    if (flat) landed.current();
  }, [flat, slug]);

  /** `through` the hole, or straight there from the dots at the top. */
  const visit = (to: string, through = false) => {
    // The way in goes away with the hole: keep the keyboard in the dialog.
    if (document.activeElement?.closest(".world-next"))
      slider.current?.focus({ preventScroll: true });
    if (slider.current) slider.current.value = "0";
    setPlace("print");
    setAsked("");
    const there = worldOf(to);
    if (there && passage.current) {
      void passage.current.enter(there, !through);
      setHeld(true);
      setTunnel(true);
    }
    if (carried)
      setRidden((been) =>
        been.length >= editorials.length
          ? [to]
          : been.includes(to)
            ? been
            : [...been, to],
      );
    setSlug(to);
  };
  const onwards = useRef(visit);
  useEffect(() => {
    onwards.current = visit;
  });
  // No live worlds here: the ride turns the prints over instead.
  useEffect(() => {
    if (!flat || !carried || allRidden) return undefined;
    const ask = window.setTimeout(() => setAsked(slug), FLAT_MS);
    const go = window.setTimeout(
      () => onwards.current(next.slug),
      FLAT_MS + DWELL * 1000,
    );
    return () => {
      window.clearTimeout(ask);
      window.clearTimeout(go);
    };
  }, [flat, carried, allRidden, slug, next.slug]);

  // Every frame: straight to the slider, through React only on arrival.
  const onTravel = (travel: number) => {
    const input = slider.current;
    const value = String(
      Math.min(100, Math.max(0, Math.round((travel / JOURNEY) * 100))),
    );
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
        data-crossed={crossing ? "" : undefined}
        style={{ ["--tint" as string]: editorial.tint }}
      >
        {flat || !id ? (
          <>
            <Horizon
              key={editorial.slug}
              className="world-canvas"
              backdrop={SPACE_ONLY}
              placement={{ wide: [0.5, 0.5], narrow: [0.5, 0.42], size: 0.5 }}
              tint={editorial.tint}
              pointer
            />
            <WorldSky tint={editorial.tint} />
            {id && (
              <Orbiting className="world-things" things={THINGS[id]} shown={4}>
                <span />
              </Orbiting>
            )}
          </>
        ) : (
          <>
            {/* The same picture in the same place while the world is made; out
                of a tunnel, the tunnel is what is seen meanwhile. */}
            {!tunnel && (
              <img
                className="world-print"
                src={printSrc(id)}
                alt=""
                style={{ "--wide": widthOf(id) } as CSSProperties}
              />
            )}
            <WorldCanvas
              key={id}
              id={id}
              journey={journey}
              sound={sound}
              carried={carried}
              last={allRidden}
              next={worldOf(next.slug) ?? undefined}
              passage={passage}
              held={held}
              gathers={tunnel}
              onTravel={onTravel}
              onThrough={() => visit(next.slug, true)}
              onFail={() => setFlat(true)}
              onReady={arrived}
              onTaken={() => setCarried(false)}
              onAsk={() => setAsked(slug)}
            />
          </>
        )}
        <canvas ref={veil} className="world-passage" aria-hidden="true" />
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
        <div className="world-tools">
          <button
            type="button"
            className="world-carry"
            aria-pressed={carried}
            onClick={toggleCarry}
          >
            <span className="world-carry-hole" aria-hidden="true" />
            {carried ? "Stop" : "Carry me"}
          </button>
          {!flat && (
            <button
              type="button"
              className="world-sound"
              aria-pressed={sound}
              onClick={toggleSound}
            >
              <span className="world-bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              Sound {sound ? "on" : "off"}
            </button>
          )}
        </div>
        {asking && (
          <div className="world-next world-next--ask">
            <p role="status">Next: {next.world}</p>
            <button
              type="button"
              className="btn btn--light world-stop"
              style={{ "--ask": `${DWELL}s` } as CSSProperties}
              onClick={() => {
                slider.current?.focus({ preventScroll: true });
                toggleCarry();
              }}
            >
              <span>Stop here?</span>
            </button>
          </div>
        )}
        {!flat && place === "hole" && (!carried || allRidden) && (
          <div className="world-next">
            {carried && allRidden ? (
              <>
                <p role="status">That was all five.</p>
                <button
                  type="button"
                  className="btn btn--line"
                  onClick={() => journey.current?.fall()}
                >
                  Ride again
                </button>
                <Link className="link" to="/looks" onClick={onClose}>
                  See them side by side
                </Link>
              </>
            ) : (
              <>
                <p>Next world</p>
                <strong>{next.world}</strong>
                <button
                  type="button"
                  className="btn btn--line"
                  // Not the second half of a double press on "Stop here?".
                  onClick={(event) => {
                    if (event.detail < 2) journey.current?.fall();
                  }}
                >
                  Keep falling
                  <span className="visually-hidden"> into {next.world}</span>
                </button>
              </>
            )}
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
                {carried
                  ? "Scroll or drag to take over"
                  : place === "inside" && id
                    ? HINTS[LAWS[id]]
                    : place === "print"
                      ? "Scroll or drag to walk in"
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
          {onChooseSize && editorial.slug === home.slug ? (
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
