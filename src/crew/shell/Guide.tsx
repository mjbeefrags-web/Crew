import { useEffect, useRef, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { prefersReducedMotion } from "../../lib/motion";
import { PLACES, placeOf } from "../data/places";
import { thing } from "../data/things";
import { Horizon } from "../horizon/Horizon";
import { plunge } from "../horizon/plunge";
import { carryMe, middleOf, readyToCarry } from "../lib/carry";
import { pullPieces } from "../lib/pullIn";
import { hear, useSound } from "../sound/sound";
import { useCrewUi } from "../state/ui";
import { Dialog } from "../ui/Dialog";
import "../styles/guide.css";

const HOLE = { wide: [0.5, 0.42], narrow: [0.5, 0.2], size: 0.5 } as const;

/**
 * The black hole's own map: the hole in the middle, everywhere it can take you
 * around it, thrown out of it as it opens. Pick one and you fall in and come
 * out there. Its main offer is the ride through the five worlds.
 *
 * Every place is an ordinary link: opened in a new tab, or without motion, it
 * simply goes there.
 */
export function Guide() {
  const setGuide = useCrewUi((state) => state.setGuide);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement | null>(null);
  const sound = useSound((state) => state.on);
  const toggleSound = useSound((state) => state.toggle);
  const here = placeOf(pathname);
  const close = () => setGuide(false);
  const middle = () => middleOf(root.current?.querySelector("canvas"), HOLE);

  useEffect(() => {
    const element = root.current;
    if (!element || prefersReducedMotion() || !element.animate) return;
    pullPieces(element, middle(), "out", 620, "guide");
  }, []);
  useEffect(() => {
    if (!sound) return undefined;
    hear("guide", { near: 0.62, tension: 0, inside: 0 });
    return () => hear("guide", null);
  }, [sound]);

  const go = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (to === pathname) return close();
    plunge(event.currentTarget, middle(), () => {
      close();
      navigate(to);
    });
  };

  return (
    <Dialog
      open
      onClose={close}
      label="Where to? The black hole can take you there"
      variant="full"
    >
      <div className="guide" ref={root}>
        <Horizon
          className="guide-hole"
          ate
          backdrop={{ kind: "mark" }}
          placement={HOLE}
          pointer
        />
        <h2 className="guide-title">Where to?</h2>
        <div className="guide-carry">
          <button
            type="button"
            className="btn btn--light"
            onPointerEnter={readyToCarry}
            onFocus={readyToCarry}
            onClick={() => carryMe(middle(), root.current ?? undefined)}
          >
            Carry me through the five worlds
          </button>
          <button
            type="button"
            className="btn btn--line"
            aria-pressed={sound}
            onClick={toggleSound}
          >
            Sound {sound ? "on" : "off"}
          </button>
        </div>
        <nav aria-label="Everywhere the black hole goes">
          <ul className="guide-places">
            {PLACES.map(({ to, name, note, thing: object }) => (
              <li key={to}>
                <a
                  href={to}
                  aria-current={here?.to === to ? "page" : undefined}
                  onClick={(event) => go(event, to)}
                >
                  <img
                    src={thing(object)}
                    alt=""
                    width={96}
                    height={96}
                    decoding="async"
                    draggable={false}
                  />
                  <strong>{name}</strong>
                  <span>{here?.to === to ? "You are here" : note}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </Dialog>
  );
}
