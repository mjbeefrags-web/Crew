import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import type { Product } from "../../domain/product";
import { trackEvent } from "../../lib/insights";
import { useSeo } from "../../lib/useSeo";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import {
  editorialFor,
  hasBakedLabel,
  isGalleryExcluded,
  isModelPhoto,
  modelSetFor,
  photoAt,
  photoFor,
  photoSrcSet,
  productTitle,
  STUDIO_FRONT,
  studioPhoto,
  studioThumb,
} from "../data/editorial";
import {
  colourInStock,
  sortSizes,
  stockFor,
  unitPrice,
  useAllProducts,
  useProduct,
} from "../lib/catalog";
import {
  deliveryMinor,
  FREE_STANDARD_FROM_MINOR,
  STANDARD_MINOR,
} from "../lib/delivery";
import { FACTS } from "../lib/facts";
import { addPiece } from "../lib/addPiece";
import { formatMinor } from "../lib/money";
import { Dialog } from "../ui/Dialog";
import { Picture } from "../ui/Picture";
import { THINGS } from "../data/things";
import { Orbiting } from "../ui/Orbiting";
import { Price } from "../ui/Price";
import { HINTS, LAWS, worldOf } from "../world/laws";
import { leadColour } from "../lib/lead";
import { ProductCard } from "../ui/ProductCard";
import { DropSignup } from "../ui/DropSignup";
import { pullPieces } from "../lib/pullIn";
import "../styles/product.css";

const loadWorld = () => import("./World");
/** Its code and its art, as soon as someone points at the button. */
const readyWorld = (slug: string) => {
  void loadWorld();
  void import("../world/art").then((m) => m.preloadArt(slug));
};
const World = lazy(() => loadWorld().then((m) => ({ default: m.World })));

type Shot = { src: string; alt: string; kind: "photo" | "art" };

function galleryFor(product: Product, colour: string | undefined): Shot[] {
  const editorial = editorialFor(product.slug);
  const title = productTitle(product.name);
  const shots: Shot[] = [];
  const photo = photoFor(product.slug, colour, product.imageUrl);
  const model = modelSetFor(product.slug);
  const worn = model !== undefined && model.colour === colour;
  if (photo)
    shots.push({
      src: photo,
      alt: worn
        ? `${title} in ${colour}, back, worn by an AI-generated model`
        : `${title} in ${colour ?? product.color}, back`,
      kind: "photo",
    });
  if (editorial)
    shots.push({
      src: editorial.artwork,
      alt: `${title} back print artwork`,
      kind: "art",
    });
  // The hoodie hanging in this colour (when the first photo is a model back).
  const hanging = colour ? studioPhoto(product.slug, colour) : "";
  if (hanging && hanging !== photo)
    shots.push({
      src: hanging,
      alt: `${title} in ${colour}, hanging`,
      kind: "photo",
    });
  // Worn: the model fronts in this colour. Otherwise the studio front with
  // the CREW chest mark, which exists in Black only (the four-colour front
  // collage has baked-in labels, so it is not shown).
  if (worn)
    model.fronts.forEach((src, index) =>
      shots.push({
        src,
        alt: `CREW hoodie in ${colour}, ${["front", "three-quarter view", "side view"][index] ?? "view"}, worn by an AI-generated model`,
        kind: "photo",
      }),
    );
  else
    shots.push({
      src: STUDIO_FRONT,
      alt: "CREW hoodie front with chest mark, shown in Black",
      kind: "photo",
    });
  for (const src of product.galleryUrls ?? [])
    if (!isGalleryExcluded(src) && !shots.some((shot) => shot.src === src))
      shots.push({
        src,
        alt: `${title}, additional view`,
        kind:
          src.includes("/art/") || src.includes("print-plates")
            ? "art"
            : "photo",
      });
  return shots;
}

const cropClass = (src: string) =>
  hasBakedLabel(src) ? "photo--crop-label" : undefined;

/**
 * An image that crossfades when its source changes (a new colour), instead
 * of blinking. The old frame stays underneath until the new one has loaded.
 */
function FadeImage({
  src,
  alt,
  eager = false,
}: {
  src: string;
  alt: string;
  eager?: boolean;
}) {
  const [layers, setLayers] = useState<{ src: string; ready: boolean }[]>([
    { src, ready: true },
  ]);
  const top = layers[layers.length - 1];
  if (top.src !== src)
    setLayers([
      { ...top, ready: true },
      { src, ready: false },
    ]);
  useEffect(() => {
    if (layers.length < 2 || !layers[layers.length - 1].ready) return undefined;
    const timer = window.setTimeout(
      () => setLayers((current) => current.slice(-1)),
      260,
    );
    return () => window.clearTimeout(timer);
  }, [layers]);
  const markReady = (value: string) =>
    setLayers((current) =>
      current.map((layer) =>
        layer.src === value ? { ...layer, ready: true } : layer,
      ),
    );
  return (
    <span className="fade">
      {layers.map((layer, position) => {
        const current = position === layers.length - 1;
        return (
          <Picture
            key={layer.src}
            src={layer.src}
            sizes="(max-width: 480px) 68vw, (max-width: 899px) 100vw, 55vw"
          >
            <img
              className={cropClass(layer.src)}
              src={layer.src}
              srcSet={photoSrcSet(layer.src)}
              // Phones are told 68vw so a 3x screen takes the 800 file (2x).
              sizes="(max-width: 480px) 68vw, (max-width: 899px) 100vw, 55vw"
              alt={current ? alt : ""}
              aria-hidden={current ? undefined : true}
              data-ready={layer.ready ? "" : undefined}
              width={800}
              height={1000}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
              ref={(element) => {
                if (
                  element?.complete &&
                  element.naturalWidth > 0 &&
                  !layer.ready
                )
                  markReady(layer.src);
              }}
              onLoad={() => markReady(layer.src)}
              onError={() => markReady(layer.src)}
            />
          </Picture>
        );
      })}
    </span>
  );
}

function Gallery({
  shots,
  onOpen,
}: {
  shots: Shot[];
  onOpen: (index: number) => void;
}) {
  const track = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const element = track.current;
    if (!element) return undefined;
    const onScroll = () =>
      setIndex(
        Math.round(element.scrollLeft / Math.max(1, element.clientWidth)),
      );
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="gallery">
      <div
        className="gallery-track"
        ref={track}
        role="group"
        aria-label="Product images"
      >
        {shots.map((shot, position) => (
          <figure
            key={`${shot.kind}-${position}`}
            className={`shot shot--${shot.kind}`}
            data-morph-target={position === 0 ? "" : undefined}
          >
            <button
              type="button"
              className="shot-open"
              onClick={() => onOpen(position)}
              aria-label={`View larger: ${shot.alt}`}
            >
              <FadeImage src={shot.src} alt={shot.alt} eager={position === 0} />
            </button>
          </figure>
        ))}
      </div>
      <p className="gallery-count" aria-hidden="true">
        {Math.min(index + 1, shots.length)} / {shots.length}
      </p>
      {shots.some((shot) => isModelPhoto(shot.src)) && (
        <p className="gallery-note">
          Model photos are AI-generated. The print is the real artwork.
        </p>
      )}
    </div>
  );
}

/**
 * Full-screen viewer. Click or tap the image to zoom in, then move the
 * pointer (or drag a finger) to travel across the print; click again to zoom
 * out. Arrow keys and the buttons move between images; Escape closes.
 */
function Viewer({
  shots,
  start,
  title,
  onClose,
}: {
  shots: Shot[];
  start: number;
  title: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 35%");
  const shot = shots[index] ?? shots[0];
  const go = (step: number) => {
    setZoom(false);
    setIndex((current) => (current + step + shots.length) % shots.length);
  };
  // Arrow keys work wherever focus is inside the viewer (it starts on Close).
  const step = useRef(go);
  step.current = go;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      step.current(event.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const aim = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(
      100,
      Math.max(0, ((event.clientX - box.left) / box.width) * 100),
    );
    const y = Math.min(
      100,
      Math.max(0, ((event.clientY - box.top) / box.height) * 100),
    );
    setOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  };
  return (
    <Dialog open onClose={onClose} label={`Images of ${title}`} variant="full">
      <div className="viewer">
        <figure className="viewer-stage">
          <button
            type="button"
            className="viewer-zoom"
            data-zoom={zoom ? "" : undefined}
            aria-pressed={zoom}
            aria-label={zoom ? "Zoom out" : "Zoom in"}
            onPointerDown={aim}
            onPointerMove={(event) => {
              if (zoom) aim(event);
            }}
            onClick={() => setZoom((value) => !value)}
          >
            <span className="viewer-frame">
              <img
                key={shot.src}
                style={{ transformOrigin: origin }}
                className={cropClass(shot.src)}
                src={shot.src}
                alt={shot.alt}
                width={800}
                height={1000}
                decoding="async"
              />
            </span>
          </button>
          <figcaption>
            <span>{shot.alt}</span>
            <span className="viewer-count" aria-live="polite">
              {index + 1} / {shots.length}
            </span>
          </figcaption>
        </figure>
        {shots.length > 1 && (
          <div className="viewer-nav">
            <button
              type="button"
              className="viewer-step"
              onClick={() => go(-1)}
              aria-label="Previous image"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <ul className="viewer-thumbs">
              {shots.map((item, position) => (
                <li key={`${item.kind}-${position}`}>
                  <button
                    type="button"
                    aria-label={`Image ${position + 1}: ${item.alt}`}
                    aria-current={position === index ? "true" : undefined}
                    onClick={() => {
                      setZoom(false);
                      setIndex(position);
                    }}
                  >
                    <img
                      className={cropClass(item.src)}
                      src={photoAt(item.src, 480)}
                      alt=""
                      width={64}
                      height={80}
                      loading="lazy"
                    />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="viewer-step"
              onClick={() => go(1)}
              aria-label="Next image"
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function SizeGuide({
  open,
  onClose,
  sizes,
}: {
  open: boolean;
  onClose: () => void;
  sizes: readonly string[];
}) {
  return (
    <Dialog open={open} onClose={onClose} label="Size guide" variant="modal">
      <div className="paper-panel">
        <h2>Size guide</h2>
        {FACTS.measurements ? (
          <table className="table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Chest (cm)</th>
                <th>Length (cm)</th>
                <th>Sleeve (cm)</th>
              </tr>
            </thead>
            <tbody>
              {FACTS.measurements.map((row) => (
                <tr key={row.size}>
                  <td>{row.size}</td>
                  <td>{row.chestCm}</td>
                  <td>{row.lengthCm}</td>
                  <td>{row.sleeveCm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <>
            <p>
              This piece comes in {sizes.join(", ")}. Garment measurements are
              still being confirmed, so we are not publishing a chart yet.
            </p>
            <p>
              Not sure which size to choose?{" "}
              <Link to="/contact" onClick={onClose}>
                Ask us
              </Link>{" "}
              and we will help before you order.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** The colour a shopper filtered by on the Shop, or the one a shared link names
 *  (?colour=Black), when it is one of this piece's. */
function arrivingColour(
  product: Product,
  state: unknown,
  search: string,
): string | undefined {
  const wanted =
    (state as { colour?: unknown } | null)?.colour ??
    new URLSearchParams(search).get("colour");
  return typeof wanted === "string" &&
    product.colors.some((item) => item.name === wanted)
    ? wanted
    : leadColour(product);
}

/**
 * Below 900 px the main Add to cart button scrolls away under the gallery and
 * accordions, so a compact bar keeps price and the next step in reach. It
 * only shows while the main button is off screen.
 */
function useOffscreen(ref: React.RefObject<HTMLElement | null>) {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined")
      return undefined;
    const observer = new IntersectionObserver(([entry]) =>
      setOff(!entry.isIntersecting),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return off;
}

/** The gallery photo the shopper is looking at (the phone gallery swipes). */
function galleryPhotoInView(): HTMLImageElement | null {
  const photos = document.querySelectorAll<HTMLImageElement>(
    ".pdp-gallery-col .shot img",
  );
  for (const photo of photos) {
    const rect = photo.getBoundingClientRect();
    if (rect.right > 0 && rect.left < window.innerWidth) return photo;
  }
  return null;
}

function Buy({ product }: { product: Product }) {
  const location = useLocation();
  const [colour, setColour] = useState<string | undefined>(() =>
    arrivingColour(product, location.state, location.search),
  );
  const [preview, setPreview] = useState<string | undefined>();
  const [viewer, setViewer] = useState<number | null>(null);
  const [size, setSize] = useState<string>("");
  const [error, setError] = useState("");
  const [guide, setGuide] = useState(false);
  const [world, setWorld] = useState(false);
  // Entering a piece's world: the page is drawn into a hole at the button,
  // then the world opens out of that same point (product.css: .dlg--full).
  const enterWorld = (button: HTMLElement) => {
    const box = button.getBoundingClientRect();
    const hole = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const root = document.documentElement;
    root.style.setProperty("--world-x", `${hole.x}px`);
    root.style.setProperty("--world-y", `${hole.y}px`);
    const main = document.getElementById("main");
    if (!main || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setWorld(true);
      return;
    }
    void loadWorld();
    pullPieces(main, hole, "in", 420, "world");
    window.setTimeout(() => setWorld(true), 340);
  };
  // "/shop/<piece>#world" goes straight in: from the flight, or a shared link.
  const navigate = useNavigate();
  const straightIn =
    Boolean(editorialFor(product.slug)) && location.hash === "#world";
  useEffect(() => {
    if (straightIn) setWorld(true);
  }, [straightIn]);
  const leaveWorld = () => {
    setWorld(false);
    if (location.hash)
      void navigate(location.pathname + location.search, {
        replace: true,
        state: location.state,
        preventScrollReset: true,
      });
    const main = document.getElementById("main");
    if (!main) return;
    for (const animation of main.getAnimations({ subtree: true }))
      if (animation.id === "world") animation.cancel();
  };
  const sizesRef = useRef<HTMLFieldSetElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const barVisible = useOffscreen(actionsRef);
  // The phone bar's own sizes: open from "Choose a size" until it is added.
  const [barSizes, setBarSizes] = useState(false);
  const barSizesRef = useRef<HTMLFieldSetElement | null>(null);
  useEffect(() => {
    if (barSizes)
      barSizesRef.current
        ?.querySelector<HTMLInputElement>("input:not(:disabled)")
        ?.focus({ preventScroll: true });
  }, [barSizes]);
  useEffect(() => {
    if (!barVisible) setBarSizes(false);
  }, [barVisible]);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const user = useAuthStore((state) => state.user);
  const editorial = editorialFor(product.slug);
  const worldId = worldOf(product.slug);
  const title = productTitle(product.name);
  const saved = wishlist.includes(product.id);
  const stock = size ? stockFor(product, colour, size) : undefined;
  const sizes = useMemo(() => sortSizes(product.sizes), [product.sizes]);
  const shots = useMemo(
    () => galleryFor(product, preview ?? colour),
    [product, preview, colour],
  );

  // A new piece (not a refreshed copy of the same one) starts fresh.
  useEffect(() => {
    setColour(arrivingColour(product, location.state, location.search));
    setPreview(undefined);
    setSize("");
    setError("");
  }, [product.id]);
  useEffect(() => {
    trackEvent("product_view", {
      productId: product.id,
      productSlug: product.slug,
    });
  }, [product.id, product.slug]);

  const focusSizes = () => {
    const fieldset = sizesRef.current;
    if (!fieldset) return;
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches;
    fieldset.scrollIntoView?.({
      block: "center",
      behavior: smooth ? "smooth" : "auto",
    });
    fieldset
      .querySelector<HTMLInputElement>("input:checked, input:not(:disabled)")
      ?.focus({ preventScroll: true });
  };

  const submit = () => {
    const problem = addPiece(product, colour, size, galleryPhotoInView());
    if (problem === "no-size") {
      setError("Choose a size to add this piece to your cart.");
      focusSizes();
    } else if (problem === "sold-out") {
      setError("That size is sold out in this colour.");
    } else {
      setError("");
      setBarSizes(false);
    }
  };

  return (
    <div className="buy">
      <div className="pdp-gallery-col">
        <Gallery shots={shots} onOpen={setViewer} />
      </div>
      <div className="buy-col">
        <div className="buy-sticky">
          {editorial && (
            <button
              type="button"
              className="buy-enter"
              style={{ "--tint": editorial.tint } as React.CSSProperties}
              onPointerEnter={() => readyWorld(editorial.slug)}
              onFocus={() => readyWorld(editorial.slug)}
              onClick={(event) => enterWorld(event.currentTarget)}
            >
              <i aria-hidden="true" />
              Enter {editorial.world}
            </button>
          )}
          <h1 className="buy-title">{title}</h1>
          <Price
            className="buy-price"
            amount={unitPrice(product)}
            currency={product.currency}
            compareAt={product.salePrice ? product.price : undefined}
          />
          {editorial && <p className="buy-line">“{editorial.line}”</p>}

          <fieldset className="opt">
            <legend>
              Colour <span>{preview ?? colour}</span>
            </legend>
            <div
              className="opt-colours"
              onPointerLeave={() => setPreview(undefined)}
            >
              {product.colors.map((item) => {
                const available = colourInStock(product, item.name);
                const thumb = studioThumb(product.slug, item.name);
                return (
                  <label
                    key={item.name}
                    className="colour"
                    title={item.name}
                    // Mouse users get a preview of the colourway on hover.
                    onPointerEnter={(event) => {
                      if (event.pointerType === "mouse") setPreview(item.name);
                    }}
                  >
                    <input
                      type="radio"
                      name="colour"
                      value={item.name}
                      checked={colour === item.name}
                      onChange={() => {
                        setColour(item.name);
                        setPreview(undefined);
                        setError("");
                      }}
                    />
                    {/* This print on the hoodie in that colour; a dot where
                        it was never photographed. */}
                    <i
                      className={thumb ? "colour-photo" : undefined}
                      style={{ background: item.value }}
                      data-out={available ? undefined : ""}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt=""
                          width={120}
                          height={150}
                          decoding="async"
                        />
                      )}
                    </i>
                    <span className="visually-hidden">
                      {item.name}
                      {available ? "" : ", sold out"}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset
            className="opt"
            ref={sizesRef}
            aria-describedby={error ? "buy-error" : undefined}
          >
            <legend>
              Size {size && <span>{size}</span>}
              <button
                type="button"
                className="link opt-guide"
                onClick={() => setGuide(true)}
              >
                Size guide
              </button>
            </legend>
            <div className="opt-sizes">
              {sizes.map((value) => {
                const count = stockFor(product, colour, value);
                const out = count === 0;
                return (
                  <label
                    key={value}
                    className="size"
                    data-out={out ? "" : undefined}
                  >
                    <input
                      type="radio"
                      name="size"
                      value={value}
                      checked={size === value}
                      disabled={out}
                      onChange={() => {
                        setSize(value);
                        setError("");
                      }}
                    />
                    <span>{value}</span>
                    {out && <span className="visually-hidden">, sold out</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {sizes.some((value) => stockFor(product, colour, value) === 0) && (
            <DropSignup
              quiet
              className="buy-gone"
              label="A size gone? Hear about the next drop first."
            />
          )}

          {stock !== undefined && stock > 0 && stock <= 3 && (
            <p className="buy-stock">
              Only {stock} left in {size}.
            </p>
          )}
          {error && (
            <p id="buy-error" className="field-error" role="alert">
              {error}
            </p>
          )}

          <div className="buy-actions" ref={actionsRef}>
            <button
              type="button"
              className="btn btn--light btn--wide btn--priced"
              onClick={submit}
            >
              Add to cart
              {/* The price is already read out above; here it is for the eye. */}
              <span className="btn-price" aria-hidden="true">
                <Price
                  amount={unitPrice(product)}
                  currency={product.currency}
                />
              </span>
            </button>
            {API_MODE && !user ? (
              <Link
                className="btn btn--line"
                to="/login"
                state={{ from: `/shop/${product.slug}` }}
              >
                Log in to save
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn--line"
                aria-pressed={saved}
                onClick={() => toggleWishlist(product.id)}
              >
                {saved ? "Saved" : "Save"}
              </button>
            )}
          </div>
          {/* What people ask before they buy, where they decide. Only what is
              confirmed: the charge is the one checkout makes. */}
          <div className="buy-note">
            <p>
              {deliveryMinor(Math.round(unitPrice(product) * 100), "standard")
                ? `Delivery in ${FACTS.deliveryCountry} is ${formatMinor(STANDARD_MINOR, product.currency)}.`
                : `Free delivery in ${FACTS.deliveryCountry}.`}{" "}
              Pay in cash when it arrives. The courier calls before delivery.
            </p>
            <ul aria-label="Before you buy">
              <li>
                <Link to="/delivery">Delivery</Link>
              </li>
              <li>
                <Link to="/returns">Returns and exchanges</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
              <li>
                <Link to="/contact">Ask us</Link>
              </li>
            </ul>
          </div>

          <div className="acc">
            <details open>
              <summary>Description</summary>
              <p>{product.description}</p>
            </details>
            <details>
              <summary>Material and care</summary>
              {FACTS.fabric ? (
                <p>{FACTS.fabric}</p>
              ) : (
                <p>
                  Fabric composition and care instructions are still being
                  confirmed. <Link to="/contact">Contact us</Link> if you need
                  them before ordering.
                </p>
              )}
            </details>
            <details>
              <summary>Size and fit</summary>
              <p>
                Available in {sizes.join(", ")}.{" "}
                {FACTS.measurements
                  ? "See the size guide for measurements."
                  : "Measurements are still being confirmed."}
              </p>
            </details>
            <details>
              <summary>Delivery and returns</summary>
              <p>
                Standard delivery is{" "}
                {formatMinor(STANDARD_MINOR, product.currency)}, free on orders
                from {formatMinor(FREE_STANDARD_FROM_MINOR, product.currency)}.
                You pay in cash on delivery.
              </p>
              <p>
                {FACTS.returns ??
                  "Returns terms are being finalised. Questions about an order? Contact us."}
              </p>
              <Link className="details-link" to="/delivery">
                Delivery details
              </Link>
            </details>
          </div>
        </div>
      </div>
      {editorial && worldId && (
        <button
          type="button"
          className="world-open"
          style={
            {
              "--tint": editorial.tint,
              "--art": `url("${editorial.artwork}")`,
            } as React.CSSProperties
          }
          onPointerEnter={() => readyWorld(editorial.slug)}
          onFocus={() => readyWorld(editorial.slug)}
          onClick={(event) =>
            enterWorld(
              event.currentTarget.querySelector<HTMLElement>(".world-hole") ??
                event.currentTarget,
            )
          }
        >
          <Orbiting
            className="world-orbit"
            things={THINGS[worldId]}
            shown={4}
            speed={0.3}
          >
            <span className="world-hole" />
          </Orbiting>
          <span className="world-pitch">
            <b>{editorial.world}</b>
            <span>Step inside the print. {HINTS[LAWS[worldId]]}.</span>
            <span className="btn btn--line">Enter its world</span>
          </span>
        </button>
      )}
      <div
        className="buy-bar"
        data-show={barVisible ? "" : undefined}
        aria-hidden={barVisible ? undefined : true}
        inert={!barVisible}
      >
        {barSizes && (
          <fieldset className="buy-bar-sizes" ref={barSizesRef}>
            <legend className="visually-hidden">Size</legend>
            {sizes.map((value) => {
              const out = stockFor(product, colour, value) === 0;
              return (
                <label
                  key={value}
                  className="size"
                  data-out={out ? "" : undefined}
                >
                  <input
                    type="radio"
                    name="bar-size"
                    value={value}
                    checked={size === value}
                    disabled={out}
                    onChange={() => {
                      setSize(value);
                      setError("");
                    }}
                  />
                  <span>{value}</span>
                  {out && <span className="visually-hidden">, sold out</span>}
                </label>
              );
            })}
          </fieldset>
        )}
        <div className="buy-bar-text">
          <span className="buy-bar-title">{title}</span>
          <span className="buy-bar-meta">
            <Price amount={unitPrice(product)} currency={product.currency} />
            <span>{size ? `${colour}, ${size}` : colour}</span>
          </span>
        </div>
        <button
          type="button"
          className="btn btn--light"
          aria-expanded={size ? undefined : barSizes}
          disabled={!size && barSizes}
          onClick={size ? submit : () => setBarSizes(true)}
        >
          {size ? "Add to cart" : "Choose a size"}
        </button>
      </div>
      {viewer !== null && (
        <Viewer
          shots={shots}
          start={viewer}
          title={title}
          onClose={() => setViewer(null)}
        />
      )}
      <SizeGuide open={guide} onClose={() => setGuide(false)} sizes={sizes} />
      {editorial && world && (
        <Suspense fallback={null}>
          <World
            editorial={editorial}
            onClose={leaveWorld}
            onChooseSize={() => {
              leaveWorld();
              window.setTimeout(
                () =>
                  sizesRef.current
                    ?.querySelector<HTMLInputElement>("input:not(:disabled)")
                    ?.focus(),
                50,
              );
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function ProductPage() {
  const { slug = "" } = useParams();
  const query = useProduct(slug);
  const all = useAllProducts();
  const product = query.data ?? undefined;
  const editorial = editorialFor(slug);
  // The photo the gallery opens on, so it can load before the catalogue.
  const opening = modelSetFor(slug)?.back;
  const related = useMemo(
    () => (all.data ?? []).filter((item) => item.slug !== slug).slice(0, 4),
    [all.data, slug],
  );

  const title = product
    ? productTitle(product.name)
    : (editorial?.title ?? "Piece");
  const structuredData = useMemo(() => {
    if (!product) return undefined;
    const inStock = product.variants?.length
      ? product.variants.some((variant) => variant.stockQuantity > 0)
      : product.available;
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: title,
      description: product.description,
      image: [
        photoFor(product.slug, leadColour(product), product.imageUrl),
        editorial?.artwork,
      ].filter(Boolean),
      brand: { "@type": "Brand", name: "CREW" },
      sku: product.variants?.[0]?.sku,
      offers: {
        "@type": "Offer",
        price: unitPrice(product).toFixed(2),
        priceCurrency: product.currency,
        availability: inStock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        url: `/shop/${product.slug}`,
      },
    };
  }, [product, title, editorial]);
  useSeo({
    title: `${title} — CREW`,
    description: product?.description ?? editorial?.line ?? "A CREW piece.",
    path: `/shop/${slug}`,
    image: editorial?.artwork ?? product?.imageUrl,
    type: "product",
    structuredData,
  });

  if (query.isPending)
    return (
      <div className="pdp pdp--loading" aria-busy="true">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/shop">Shop</Link> <span aria-hidden="true">/</span>{" "}
          <span aria-current="page">{title}</span>
        </nav>
        <div className="buy">
          <div className="pdp-gallery-col">
            {editorial && (
              <div className="gallery">
                <div className="gallery-track">
                  <figure className={`shot shot--${opening ? "photo" : "art"}`}>
                    {opening ? (
                      <FadeImage
                        src={opening}
                        alt={`${editorial.title}, back, worn by an AI-generated model`}
                        eager
                      />
                    ) : (
                      <img
                        src={editorial.artwork}
                        alt={`${editorial.title} back print artwork`}
                        width={664}
                        height={900}
                      />
                    )}
                  </figure>
                </div>
              </div>
            )}
          </div>
          <div className="buy-col">
            <div className="buy-sticky">
              {editorial && (
                <a
                  className="buy-enter"
                  href="#world"
                  style={{ "--tint": editorial.tint } as React.CSSProperties}
                >
                  <i aria-hidden="true" />
                  Enter {editorial.world}
                </a>
              )}
              <h1 className="buy-title">{editorial?.title ?? "Loading"}</h1>
              <span className="price price--pending" aria-hidden="true" />
              <p role="status" className="visually-hidden">
                Loading price and sizes
              </p>
            </div>
          </div>
        </div>
      </div>
    );

  if (query.isError)
    return (
      <div className="state state--page" role="alert">
        <h1>This piece could not load</h1>
        <p>Check your connection and try again.</p>
        <button
          type="button"
          className="btn btn--light"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </div>
    );

  if (!product)
    return (
      <div className="state state--page">
        <h1>We can’t find that piece</h1>
        <p>It may have moved or sold through.</p>
        <Link className="btn btn--light" to="/shop">
          Back to the shop
        </Link>
      </div>
    );

  return (
    <div
      className="pdp"
      style={editorial ? { ["--tint" as string]: editorial.tint } : undefined}
    >
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/shop">Shop</Link> <span aria-hidden="true">/</span>{" "}
        <span aria-current="page">{title}</span>
      </nav>
      <Buy product={product} />
      {related.length > 0 && (
        <section className="related" aria-labelledby="related-title">
          <h2 id="related-title">The other pieces</h2>
          <ul className="grid grid--four">
            {related.map((item) => (
              <li key={item.id}>
                <ProductCard product={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
