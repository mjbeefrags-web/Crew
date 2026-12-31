import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Product } from "../../domain/product";
import { editorialFor, productTitle, studioThumb } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { SPACE_ONLY } from "../horizon/texture";
import { addPiece } from "../lib/addPiece";
import { colourInStock, unitPrice } from "../lib/catalog";
import { preloadProductPage } from "../lib/morph";
import {
  createRail,
  hangerOf,
  PHONE,
  picture,
  placeAt,
  RY,
  WIDE,
  type Hung,
  type Scene,
} from "../rail/line";
import { RailCanvas } from "../rail/RailCanvas";
import { onPicture } from "../rail/railGl";
import { worldOf } from "../world/laws";
import { Choices, problemText, sizeHeld } from "./Choices";
import { Price } from "./Price";

const NARROW = "(max-width: 560px)";
/** The hole in the opening: where in its own canvas, and how big. */
const FAR_OFF = {
  wide: [0.4, 0.62],
  narrow: [0.4, 0.62],
  size: 0.62,
} as const;
/** The hoodie stays off its hook this long before the row closes up. */
const LEAVES_MS = 850;

function useScene(): Scene {
  const [narrow, setNarrow] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.(NARROW).matches ?? false),
  );
  useEffect(() => {
    const query = window.matchMedia?.(NARROW);
    if (!query) return undefined;
    const look = () => setNarrow(query.matches);
    look();
    query.addEventListener("change", look);
    return () => query.removeEventListener("change", look);
  }, []);
  return narrow ? PHONE : WIDE;
}

/** Where the chosen one's photo sits on the picture of the room. */
function frontBox(key: string, scene: Scene): CSSProperties {
  const [hx, hy] = hangerOf(key) as [number, number];
  const { x, z } = placeAt(0, scene);
  const top = RY - 0.075 + hy * 1.08;
  const [left, up] = onPicture(scene, [x - hx * 0.88, top, z]);
  const [right, down] = onPicture(scene, [x + (1 - hx) * 0.88, top - 1.08, z]);
  const part = (value: number) => `${(value * 100).toFixed(3)}%`;
  return {
    left: part(left),
    top: part(up),
    width: part(right - left),
    height: part(down - up),
  };
}

/**
 * The room itself: wall, floor and rail in one picture, with the opening cut
 * out of it and the live hole behind. Drawn before anything is known about
 * the pieces, so the page never opens empty.
 */
export function RackRoom({
  live = false,
  children,
}: {
  live?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="rack-room" data-live={live ? "" : undefined}>
      <div className="rack-picture">
        <div className="rack-sky">
          <Horizon backdrop={SPACE_ONLY} placement={FAR_OFF} ate />
        </div>
        <picture>
          <source
            media={NARROW}
            srcSet={PHONE.room}
            width={1120}
            height={1600}
          />
          <img
            className="rack-wall"
            src={WIDE.room}
            alt=""
            width={2400}
            height={1263}
            fetchPriority="high"
          />
        </picture>
        {/* The rest of the row, until the live one is drawn (or instead of
            it, without a graphics chip). */}
        <picture>
          <source media={NARROW} srcSet="/images/rail/row-phone.webp" />
          <img className="rack-row" src="/images/rail/row-wide.webp" alt="" />
        </picture>
        {children}
      </div>
    </div>
  );
}

const Arrow = ({ way }: { way: "left" | "right" }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path
      d={way === "left" ? "M15 4 7 12l8 8" : "m9 4 8 8-8 8"}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
  </svg>
);

/**
 * The Shop's rail: every hoodie in every colour on one rail, and what you
 * need to buy the one in front. The rail is a picture of these controls, not
 * the other way round: everything it does, a button here does too.
 */
export function Rack({
  hung,
  at,
  onMoved,
}: {
  hung: readonly Hung[];
  /** The hoodie the address asks for, if it does. */
  at: string;
  /** The rail came to rest on this one because someone moved it. */
  onMoved: (key: string) => void;
}) {
  const scene = useScene();
  const navigate = useNavigate();
  const id = useId();
  const first = Math.max(
    0,
    hung.findIndex((one) => one.key === at),
  );
  const [rail] = useState(() => createRail(hung.length, first));
  const [front, setFront] = useState(first);
  const [live, setLive] = useState(false);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const wake = useRef<() => void>(() => undefined);
  const photo = useRef<HTMLImageElement | null>(null);
  const leaving = useRef(0);
  const keys = useMemo(() => hung.map((one) => one.key), [hung]);
  const mine = useRef(at);
  useEffect(() => () => window.clearTimeout(leaving.current), []);

  const { product, colour, key } = hung[front]!;
  // Everything here is a hoodie, so its name goes without the word.
  const title = productTitle(product.name).replace(/\s+Hoodie$/i, "");
  // A size carries over to the next hoodie only if that one has it.
  const size = sizeHeld(product, colour, picked);
  const soldOut = !colourInStock(product, colour);
  const products = useMemo(() => {
    const seen = new Map<string, Product>();
    for (const one of hung) seen.set(one.product.id, one.product);
    return [...seen.values()];
  }, [hung]);

  const go = (index: number) => {
    if (index < 0) return;
    window.clearTimeout(leaving.current);
    rail.goTo(index);
    setFront(rail.front());
    setError("");
    wake.current();
  };
  const step = (way: 1 | -1) => {
    window.clearTimeout(leaving.current);
    rail.next(way);
    setFront(rail.front());
    setError("");
    wake.current();
  };
  const find = (piece: Product, name: string) =>
    hung.findIndex((one) => one.product.id === piece.id && one.colour === name);
  /** A print in the colour you are looking at, or its nearest one. */
  const goToPrint = (piece: Product) => {
    const same = find(piece, colour);
    if (same >= 0 && colourInStock(piece, colour)) return go(same);
    const options = hung
      .map((one, index) => ({ one, index }))
      .filter(({ one }) => one.product.id === piece.id);
    const open = options.filter(({ one }) => colourInStock(piece, one.colour));
    const nearest = (open.length ? open : options).sort(
      (a, b) => Math.abs(rail.offset(a.index)) - Math.abs(rail.offset(b.index)),
    )[0];
    go(nearest?.index ?? -1);
  };
  // Back, Forward, or a link to another hoodie while the Shop is open.
  useEffect(() => {
    if (at === mine.current) return;
    mine.current = at;
    const index = hung.findIndex((one) => one.key === at);
    if (index >= 0 && index !== rail.front()) go(index);
  }, [at]);

  const page = `/shop/${product.slug}`;
  const add = () => {
    const problem = addPiece(product, colour, size, photo.current);
    if (problem) {
      setError(problemText(problem));
      return;
    }
    setError("");
    // It has left the rail; a moment later the row closes up behind it.
    const taken = front;
    leaving.current = window.setTimeout(() => {
      if (rail.front() !== taken) return;
      rail.take(taken);
      setFront(rail.front());
      wake.current();
    }, LEAVES_MS);
  };

  const editorial = editorialFor(product.slug);

  return (
    <section
      className="rack"
      aria-labelledby={`${id}-name`}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "ArrowLeft") step(-1);
        else if (event.key === "ArrowRight") step(1);
        else return;
        event.preventDefault();
      }}
    >
      <RackRoom live={live}>
        <img
          ref={photo}
          className="rack-front"
          src={picture(key, 1024)}
          alt=""
          width={1024}
          height={1024}
          style={frontBox(key, scene)}
        />
        <RailCanvas
          keys={keys}
          rail={rail}
          scene={scene}
          wake={wake}
          onFront={(index) => {
            setFront(index);
            setError("");
          }}
          onSettled={(index) => {
            const now = hung[index]!.key;
            mine.current = now;
            onMoved(now);
          }}
          onTap={(index) => {
            if (index !== rail.front()) go(index);
            else navigate(page, { state: { colour } });
          }}
          onLive={setLive}
        />
      </RackRoom>

      <div className="rack-prints">
        <button type="button" className="rack-arrow" onClick={() => step(-1)}>
          <Arrow way="left" />
          <span className="visually-hidden">Previous hoodie</span>
        </button>
        <div role="group" aria-label="Prints" className="rack-five">
          {products.map((piece) => {
            const name = productTitle(piece.name).replace(/\s+Hoodie$/i, "");
            const thumb = editorialFor(piece.slug)?.artwork ?? piece.imageUrl;
            return (
              <button
                key={piece.id}
                type="button"
                className="rack-print"
                aria-pressed={piece.id === product.id}
                title={name}
                onClick={() => goToPrint(piece)}
              >
                <img
                  src={studioThumb(piece.slug, colour) || thumb}
                  alt=""
                  width={120}
                  height={150}
                  decoding="async"
                />
                <span className="visually-hidden">{name}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="rack-arrow" onClick={() => step(1)}>
          <Arrow way="right" />
          <span className="visually-hidden">Next hoodie</span>
        </button>
      </div>

      <div className="rack-buy">
        <div className="rack-what">
          <h2 id={`${id}-name`}>{title}</h2>
          <Price
            amount={unitPrice(product)}
            currency={product.currency}
            compareAt={product.salePrice ? product.price : undefined}
          />
        </div>

        <Choices
          id={id}
          product={product}
          colours={product.colors.filter(
            (item) => find(product, item.name) >= 0,
          )}
          colour={colour}
          size={size}
          error={error}
          onColour={(next) => go(find(product, next))}
          onSize={(next) => {
            setPicked(next);
            setError("");
          }}
          onAdd={add}
        />
      </div>
      <p className="rack-links">
        <Link
          className="link"
          to={page}
          state={{ colour }}
          onPointerEnter={() => void preloadProductPage()}
        >
          See this hoodie
        </Link>
        {editorial && worldOf(product.slug) && (
          <Link className="link" to={`${page}#world`} state={{ colour }}>
            Enter its world
          </Link>
        )}
      </p>
      <p className="visually-hidden" aria-live="polite">
        {title}, {colour}
        {soldOut ? ", sold out" : ""}
      </p>
    </section>
  );
}
