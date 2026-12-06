import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link } from "react-router-dom";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";
import { psychedelicProducts } from "../data/psychedelicProducts";
import { useCommerceStore } from "../state/commerceStore";
import { formatCurrency } from "../utils/formatCurrency";
import { dropColorways } from "../data/drops";
import {
  V2BlackHole,
  V2Cosmos,
  V2Loading,
  V2WaitingRoom,
} from "../components/V2World";
import { V2Header } from "../components/V2Header";
import { V2Room } from "../components/V2Room";
import { V2SolarSystem } from "../components/V2SolarSystem";
import { V2SacredGeometry } from "../components/V2SacredGeometry";
import { SacredSigil } from "../components/SacredSigil";
import { routeSeo } from "../config/seo";
import { useSeo } from "../lib/useSeo";
import { useScrollReveal } from "../lib/useScrollReveal";
import "../styles/v2.css";

/**
 * Storefront v2 — commerce first, art direction second.
 *
 * The brief: keep the soul of CREWWW (the five worlds, the print-as-a-door
 * idea) but make it read like a shop an expensive brand would ship: clear
 * prices, sizes, add-to-bag, delivery and returns, a size guide, and a bag you
 * can edit. Nothing here needs a GPU: every psychedelic surface is a CSS
 * gradient, so the page stays cool on a laptop and instant on a phone.
 */

const sizes = ["S", "M", "L", "XL"] as const;

const catalogue = psychedelicProducts.map((product, index) => ({
  product,
  piece: psychedelicPieces[index % psychedelicPieces.length],
}));

const heroProduct = catalogue[0];
const heroPhoto = psychedelicPieces[0].photo ?? catalogue[0].product.imageUrl;

const SIZE_ROWS = [
  ["S", "56", "68", "62"],
  ["M", "59", "70", "64"],
  ["L", "62", "72", "66"],
  ["XL", "65", "74", "68"],
] as const;

const SERVICE = [
  {
    title: "Cash on delivery",
    body: "Pay the courier when the box is in your hands. No card needed online.",
  },
  {
    title: "Egypt-wide delivery",
    body: "2–4 working days in Cairo and Giza, 3–7 to every other governorate.",
  },
  {
    title: "14-day returns",
    body: "Unworn, tags on, original packaging. We collect from your address.",
  },
  {
    title: "Real humans",
    body: "Size questions, order changes, styling: reply on WhatsApp or email.",
  },
];

const FAQ = [
  [
    "How do the hoodies fit?",
    "Relaxed, boxy and true to size. Between two sizes, take the larger one for the intended oversized line. Every piece is a unisex cut in S–XL.",
  ],
  [
    "What is the print like?",
    "Full-colour DTG on the back, applied in small runs. The ink sits in the fleece, so it stays soft and does not crack like a plastic transfer.",
  ],
  [
    "How long does delivery take?",
    "Cairo and Giza usually 2–4 working days. Other governorates 3–7. You get a tracking message the moment the courier collects the parcel.",
  ],
  [
    "Can I exchange a size?",
    "Yes. Request an exchange within 14 days of delivery, keep the tags on, and we will send the replacement size with the return courier.",
  ],
];

function Bag({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lines = useCommerceStore((state) => state.cartLines);
  const setLineQuantity = useCommerceStore((state) => state.setLineQuantity);
  const removeCartLine = useCommerceStore((state) => state.removeCartLine);

  const find = (productId: string) =>
    catalogue.find(
      ({ product }) => product.id === productId || product.slug === productId,
    );

  const subtotal = lines.reduce((total, line) => {
    const entry = find(line.productId);
    return total + (entry?.product.price ?? 0) * line.quantity;
  }, 0);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="v2-bag"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      <div className="v2-bag-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="v2-bag-panel">
        <span className="v2-bag-sigil" aria-hidden="true">
          <SacredSigil variant="iris" />
        </span>
        <header>
          <h2>Your bag</h2>
          <button type="button" onClick={onClose} aria-label="Close bag">
            Close ✕
          </button>
        </header>

        {lines.length === 0 ? (
          <div className="v2-bag-empty">
            <img
              className="v2-bag-empty-mark"
              src="/media/worlds/bubble-mark.webp"
              alt=""
              width={700}
              height={327}
              loading="lazy"
              aria-hidden="true"
            />
            <p>Your bag is empty.</p>
            <button type="button" onClick={onClose}>
              Shop the five pieces
            </button>
          </div>
        ) : (
          <>
            <ul className="v2-bag-lines">
              {lines.map((line, index) => {
                const entry = find(line.productId);
                const product = entry?.product;
                return (
                  <li key={`${line.productId}-${line.size}-${line.color}`}>
                    <img
                      src={product?.imageUrl ?? heroPhoto}
                      alt=""
                      width={160}
                      height={200}
                      loading="lazy"
                    />
                    <div>
                      <strong>{product?.name ?? "CREWWW hoodie"}</strong>
                      <p>
                        {line.color} · {line.size}
                      </p>
                      <div className="v2-bag-qty">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${product?.name ?? "item"}`}
                          onClick={() =>
                            setLineQuantity(
                              index,
                              Math.max(1, line.quantity - 1),
                            )
                          }
                        >
                          −
                        </button>
                        <span aria-label="Quantity">{line.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${product?.name ?? "item"}`}
                          onClick={() =>
                            setLineQuantity(index, line.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="v2-bag-line-end">
                      <span>
                        {formatCurrency(
                          (product?.price ?? 0) * line.quantity,
                          product?.currency ?? "USD",
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCartLine(index)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="v2-bag-total">
              <span>Subtotal</span>
              <strong>{formatCurrency(subtotal, "USD")}</strong>
            </div>
            <p className="v2-bag-note">
              Shipping is calculated at checkout. Cash on delivery available
              across Egypt.
            </p>
            <Link
              className="v2-btn v2-btn--solid"
              to="/v2/checkout"
              onClick={onClose}
            >
              Checkout <span>→</span>
            </Link>
            <Link className="v2-bag-view" to="/v2/cart" onClick={onClose}>
              View full bag
            </Link>
          </>
        )}
      </aside>
    </div>
  );
}

/**
 * The five hoodies as a breathing slideshow in the hero plate: crossfade
 * every few seconds, pauses on hover/focus/manual control, and holds still
 * for reduced motion. The figcaption always names the visible piece.
 */
function HeroSlideshow() {
  const [slide, setSlide] = useState(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
    ) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      if (!pausedRef.current) {
        setSlide((current) => (current + 1) % catalogue.length);
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  const step = (delta: number) => {
    pausedRef.current = true;
    setSlide(
      (current) => (current + delta + catalogue.length) % catalogue.length,
    );
  };

  const active = catalogue[slide];

  return (
    <figure className="v2-hero-plate">
      <div
        className="v2-hero-slides"
        role="group"
        aria-roledescription="carousel"
        aria-label="The five hoodies"
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onFocus={() => {
          pausedRef.current = true;
        }}
        onBlur={() => {
          pausedRef.current = false;
        }}
      >
        {catalogue.map((entry, index) => (
          <img
            key={entry.product.id}
            className={index === slide ? "is-active" : ""}
            // Only the visible slide and the next one download; the rest
            // stay unloaded until they rotate in (mobile payload diet).
            src={
              index === slide || index === (slide + 1) % catalogue.length
                ? (entry.piece.photo ?? entry.product.imageUrl)
                : undefined
            }
            alt={
              index === slide
                ? `${entry.piece.name} hoodie in ${entry.product.color}`
                : ""
            }
            aria-hidden={index !== slide}
            width={900}
            height={1125}
            loading={index === 0 ? "eager" : "lazy"}
            fetchPriority={index === 0 ? "high" : undefined}
            decoding="async"
          />
        ))}
      </div>
      <div className="v2-hero-slide-controls">
        <button
          type="button"
          aria-label="Previous hoodie"
          onClick={() => step(-1)}
        >
          ←
        </button>
        <span className="v2-hero-slide-dots">
          {catalogue.map((entry, index) => (
            <button
              key={entry.product.id}
              type="button"
              className={index === slide ? "is-active" : ""}
              aria-label={`Show ${entry.piece.name}`}
              aria-current={index === slide || undefined}
              onClick={() => {
                pausedRef.current = true;
                setSlide(index);
              }}
            >
              <i aria-hidden="true" />
            </button>
          ))}
        </span>
        <button type="button" aria-label="Next hoodie" onClick={() => step(1)}>
          →
        </button>
      </div>
      <figcaption>
        <span>
          {active.piece.world.glyph} {active.piece.world.name}
        </span>
        <strong>{active.piece.name}</strong>
        <em>{formatCurrency(active.product.price, "USD")}</em>
      </figcaption>
    </figure>
  );
}

export function V2StorefrontPage() {
  const [bagOpen, setBagOpen] = useState(false);
  const [sort, setSort] = useState<"featured" | "price" | "name">("featured");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [added, setAdded] = useState("");
  const [joined, setJoined] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [intro, setIntro] = useState(false);
  const [sizeFilter, setSizeFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");

  const mainRef = useRef<HTMLElement | null>(null);
  useScrollReveal(mainRef);
  const addCartLine = useCommerceStore((state) => state.addCartLine);
  const cartLines = useCommerceStore((state) => state.cartLines);
  const bagCount = cartLines.reduce((total, line) => total + line.quantity, 0);

  // The storefront is the index route, so it owns the home metadata.
  const seo = useMemo(() => routeSeo("/"), []);
  useSeo({ ...seo, owner: "page" });

  // The old site opened with a full-screen boot screen. Restored as a short,
  // once-per-session intro: never on reduced motion or "still", never blocking
  // the shop (it is pointer-transparent and fades itself out).
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (window.sessionStorage.getItem("crewww:v2-intro") === "1")
      return undefined;
    const reduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduce || document.documentElement.dataset.graphics === "still")
      return undefined;
    window.sessionStorage.setItem("crewww:v2-intro", "1");
    setIntro(true);
    const timer = window.setTimeout(() => setIntro(false), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const products = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = catalogue.filter(({ product, piece }) => {
      const matchesQuery = needle
        ? `${product.name} ${piece.name} ${piece.world.name} ${product.collection}`
            .toLowerCase()
            .includes(needle)
        : true;
      const matchesSize = !sizeFilter || product.sizes.includes(sizeFilter);
      const matchesColor = !colorFilter || product.color === colorFilter;
      return matchesQuery && matchesSize && matchesColor;
    });
    if (sort === "price")
      return [...list].sort((a, b) => a.product.price - b.product.price);
    if (sort === "name")
      return [...list].sort((a, b) =>
        a.product.name.localeCompare(b.product.name),
      );
    return list;
  }, [query, sort, sizeFilter, colorFilter]);

  const chooseSize = (id: string, size: string) =>
    setChosen((current) => ({ ...current, [id]: size }));

  const add = (id: string) => {
    const entry = catalogue.find(({ product }) => product.id === id);
    if (!entry) return;
    const size = chosen[id] ?? "M";
    addCartLine({
      productId: entry.product.id,
      size,
      color: entry.product.color,
      quantity: 1,
    });
    setAdded(`${entry.piece.name} · ${size}`);
    window.setTimeout(() => setAdded(""), 2600);
  };

  return (
    <div className="v2">
      <a className="v2-skip" href="#main-content">
        Skip to content
      </a>

      <div className="v2-announce">
        <span>Free shipping over $150</span>
        <span>Cash on delivery in Egypt</span>
        <span>14-day returns</span>
      </div>

      <V2Header bagCount={bagCount} onBagOpen={() => setBagOpen(true)} />

      <main id="main-content" tabIndex={-1} ref={mainRef}>
        {/* ---------------------------------------------------------------- */}
        <section className="v2-hero" aria-labelledby="v2-title">
          {/* v1 soul restored: full immersive room, calm v2 body. */}
          <V2Room />
          <V2Cosmos />
          <div className="v2-hero-copy">
            <p className="v2-eyebrow">Drop 02 — Psychedelic Minds</p>
            <h1 id="v2-title">
              Wear your
              <br />
              <em>frequency.</em>
            </h1>
            <p className="v2-lede">
              Five heavyweight hoodies. Each back print is a door into a
              different state of mind. Made to be worn on a Tuesday, not saved
              for a launch.
            </p>
            <div className="v2-hero-buy">
              <Link
                className="v2-btn v2-btn--solid"
                to={`/v2/products/${heroProduct.product.slug}`}
              >
                Shop the drop <span>→</span>
              </Link>
              <a className="v2-btn v2-btn--ghost" href="#shop">
                All five pieces
              </a>
            </div>
            <dl className="v2-hero-facts">
              <div>
                <dt>Fabric</dt>
                <dd>480 GSM fleece</dd>
              </div>
              <div>
                <dt>Print</dt>
                <dd>Full-colour DTG</dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>Egypt, 2–7 days</dd>
              </div>
            </dl>
          </div>

          <div className="v2-hero-visual">
            <div className="v2-hero-halo" aria-hidden="true" />
            {/* full solar system moved from logo to here, synchronized, behind product */}
            <V2SolarSystem />
            <HeroSlideshow />
            <img
              className="v2-hero-art"
              src={psychedelicThumb(heroProduct.piece.artwork)}
              alt=""
              aria-hidden="true"
              width={420}
              height={560}
              loading="lazy"
              decoding="async"
            />
            <p className="v2-hero-caption">
              The print is the door. The hoodie is how you carry it.
            </p>
          </div>
        </section>

        {/* sacred geometry: staring at another world you don't understand */}
        <V2SacredGeometry />

        <ul className="v2-trust">
          {SERVICE.map((item) => (
            <li key={item.title}>
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </li>
          ))}
        </ul>

        {/* ---------------------------------------------------------------- */}
        <div className="v2-ticker" aria-hidden="true">
          <div>
            {[0, 1].map((copy) => (
              <span key={copy}>
                New season · Drop 02 · Five hoodies · Full-colour DTG · Ships
                from Cairo · Cash on delivery ·
              </span>
            ))}
          </div>
        </div>

        <V2BlackHole />

        {/* ---------------------------------------------------------------- */}
        {/* v1's brush: the five back prints, held as posters on a rail. */}
        <section
          className="v2-plates"
          id="plates"
          data-reveal
          aria-labelledby="v2-plates-title"
        >
          <header className="v2-section-head">
            <div>
              <p className="v2-eyebrow">Five plates — one press run</p>
              <h2 id="v2-plates-title">
                Five states <em>of mind.</em>
              </h2>
            </div>
            <p className="v2-section-note">
              The five back prints, held exactly as they leave the press. Hover
              a plate to lift it out of the row; open it to walk into its world.
            </p>
          </header>

          <ul className="v2-rail">
            {psychedelicPieces.map((piece, index) => (
              <li
                key={piece.id}
                style={{ "--accent": piece.accent } as CSSProperties}
              >
                <Link
                  to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
                >
                  <figure>
                    <img
                      src={psychedelicThumb(piece.artwork)}
                      alt={`${piece.name} back print`}
                      width={420}
                      height={560}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption>
                      <span>
                        0{index + 1} / {piece.signal}
                      </span>
                      <strong>{piece.name}</strong>
                      <em>
                        {piece.world.glyph} {piece.world.name}
                      </em>
                    </figcaption>
                  </figure>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="v2-shop"
          id="shop"
          data-reveal
          data-motion-scope
          aria-labelledby="v2-shop-title"
        >
          {/* The stairwell world behind the shop: breathing backdrop,
              scroll-scrubbed sigil, orbiting planets. Decorative only. */}
          <div className="v2-shop-bg" aria-hidden="true">
            <span className="v2-shop-sigil">
              <SacredSigil variant="iris" />
            </span>
            <span className="v2-shop-orbit v2-shop-orbit--1">
              <span className="v2-shop-planetwrap">
                <i className="v2-solar-planet v2-solar-planet--earth" />
                <span className="v2-geo-moon-orbit">
                  <i className="v2-geo-moon" />
                </span>
              </span>
            </span>
            <span className="v2-shop-orbit v2-shop-orbit--2">
              <span className="v2-shop-planetwrap">
                <i className="v2-solar-planet v2-solar-planet--mars" />
              </span>
            </span>
            <span className="v2-shop-orbit v2-shop-orbit--3">
              <span className="v2-shop-planetwrap">
                <i className="v2-solar-planet v2-solar-planet--saturn" />
                <i className="v2-solar-ring v2-solar-ring--saturn" />
              </span>
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ top: "12%", left: "8%" }}
            >
              ✦
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ top: "30%", right: "10%", animationDelay: "-1.4s" }}
            >
              ✧
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ bottom: "22%", left: "16%", animationDelay: "-2.2s" }}
            >
              ✦
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ bottom: "12%", right: "20%", animationDelay: "-0.7s" }}
            >
              ✧
            </span>
          </div>
          <header className="v2-section-head">
            <div>
              <p className="v2-eyebrow">The edit — five pieces</p>
              <h2 id="v2-shop-title">
                One drop. <em>Five worlds.</em>
              </h2>
            </div>
            <div className="v2-shop-tools">
              <label>
                <span className="v2-visually-hidden">Search the drop</span>
                <input
                  type="search"
                  placeholder="Search: loop, time, frequency…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label>
                <span className="v2-visually-hidden">Sort products</span>
                <select
                  value={sort}
                  onChange={(event) =>
                    setSort(event.target.value as typeof sort)
                  }
                >
                  <option value="featured">Featured</option>
                  <option value="price">Price: low to high</option>
                  <option value="name">Name</option>
                </select>
              </label>
            </div>
          </header>

          <div className="v2-filter-row">
            <fieldset>
              <legend>Size</legend>
              {["", ...sizes].map((size) => (
                <button
                  key={size || "all"}
                  type="button"
                  className="v2-filter-chip"
                  aria-pressed={sizeFilter === size}
                  onClick={() => setSizeFilter(size)}
                >
                  {size || "All"}
                </button>
              ))}
            </fieldset>
            <fieldset>
              <legend>Colour</legend>
              {dropColorways.map((colour) => (
                <button
                  key={colour.name}
                  type="button"
                  className="v2-swatch"
                  title={colour.name}
                  aria-label={`Filter ${colour.name}`}
                  aria-pressed={colorFilter === colour.name}
                  style={{ background: colour.value }}
                  onClick={() =>
                    setColorFilter(
                      colorFilter === colour.name ? "" : colour.name,
                    )
                  }
                />
              ))}
            </fieldset>
            {(sizeFilter || colorFilter) && (
              <button
                type="button"
                className="v2-filter-chip"
                onClick={() => {
                  setSizeFilter("");
                  setColorFilter("");
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {products.length === 0 ? (
            <p className="v2-empty">
              Nothing matches “{query}”. Try “loop”, “time” or clear the search.
            </p>
          ) : (
            <div className="v2-grid">
              {products.map(({ product, piece }) => (
                <article className="v2-card" key={product.id}>
                  <Link
                    className="v2-card-media"
                    to={`/v2/products/${product.slug}`}
                    aria-label={`View ${piece.name} hoodie`}
                  >
                    <img
                      src={product.imageUrl}
                      alt={`${piece.name} hoodie in ${product.color}`}
                      width={800}
                      height={1000}
                      loading="lazy"
                      decoding="async"
                    />
                    <img
                      className="v2-card-art"
                      src={psychedelicThumb(piece.artwork)}
                      alt=""
                      aria-hidden="true"
                      width={420}
                      height={560}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="v2-card-world">
                      {piece.world.glyph} {piece.world.name}
                    </span>
                  </Link>

                  <div className="v2-card-info">
                    <div>
                      <h3>
                        <Link to={`/v2/products/${product.slug}`}>
                          {piece.name}
                        </Link>
                      </h3>
                      <p className="v2-card-line">{piece.line}</p>
                    </div>
                    <strong>
                      {formatCurrency(product.price, product.currency)}
                    </strong>
                  </div>

                  <div
                    className="v2-card-sizes"
                    role="group"
                    aria-label={`Size for ${piece.name}`}
                  >
                    {sizes.map((size) => {
                      const active = (chosen[product.id] ?? "M") === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={active}
                          onClick={() => chooseSize(product.id, size)}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    className="v2-card-add"
                    onClick={() => add(product.id)}
                  >
                    Add to bag — {product.color}
                  </button>
                </article>
              ))}
            </div>
          )}

          {added && (
            <p className="v2-toast" role="status">
              Added to bag: {added}
              <button type="button" onClick={() => setBagOpen(true)}>
                View bag
              </button>
            </p>
          )}
        </section>

        <section
          className="v2-worlds"
          id="worlds"
          data-reveal
          aria-labelledby="v2-worlds-title"
        >
          {/* The eye-door world behind the five: breathing backdrop,
              scroll-scrubbed sigil, orbiting planets. Decorative only. */}
          <div className="v2-worlds-bg" aria-hidden="true">
            <span className="v2-worlds-sigil">
              <SacredSigil variant="iris" />
            </span>
            <span className="v2-shop-orbit v2-shop-orbit--2">
              <span className="v2-shop-planetwrap">
                <i className="v2-solar-planet v2-solar-planet--neptune" />
              </span>
            </span>
            <span className="v2-shop-orbit v2-shop-orbit--3">
              <span className="v2-shop-planetwrap">
                <i className="v2-solar-planet v2-solar-planet--venus" />
              </span>
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ top: "14%", left: "10%" }}
            >
              ✦
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ top: "24%", right: "12%", animationDelay: "-1.8s" }}
            >
              ✧
            </span>
            <span
              className="v2-shop-sparkle"
              style={{ bottom: "16%", right: "18%", animationDelay: "-0.9s" }}
            >
              ✦
            </span>
          </div>
          <header className="v2-section-head">
            <div>
              <p className="v2-eyebrow">Why five</p>
              <h2 id="v2-worlds-title">
                The print is <em>a door.</em>
              </h2>
            </div>
            <p className="v2-section-note">
              Every piece is built around one world from the Psychedelic Minds
              set. Pick the one you want to live in; the garment is the same
              weight, cut and finish either way.
            </p>
          </header>

          <ol className="v2-world-list">
            {psychedelicPieces.map((piece, index) => (
              <li
                key={piece.id}
                style={{ "--world": piece.accent } as CSSProperties}
              >
                <span className="v2-world-index">0{index + 1}</span>
                <div>
                  <p>
                    {piece.world.glyph} {piece.world.name}
                  </p>
                  <h3>{piece.name}</h3>
                  <span>{piece.world.realm}</span>
                </div>
                <img
                  src={psychedelicThumb(piece.artwork)}
                  alt={`${piece.name} back print`}
                  width={420}
                  height={560}
                  loading="lazy"
                  decoding="async"
                />
              </li>
            ))}
          </ol>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* v1's brush: one world, full bleed, oversized serif. */}
        <section
          className="v2-feature"
          data-reveal
          aria-labelledby="v2-feature-title"
          style={
            {
              "--art": `url(${psychedelicThumb(psychedelicPieces[2].artwork)})`,
            } as CSSProperties
          }
        >
          <div className="v2-feature-art" aria-hidden="true" />
          <div className="v2-feature-copy">
            <p className="v2-eyebrow">Concept 03 / The becoming room</p>
            <h2 id="v2-feature-title">
              Unfinished <em>evolution.</em>
            </h2>
            <p>
              “Still becoming something.” TV snow, half-drawn rooms and a figure
              that refuses to finish itself — for the ones who are mid-becoming
              and not sorry about it.
            </p>
            <Link
              className="v2-btn v2-btn--pink"
              to={`/v2/products/${catalogue[2].product.slug}`}
            >
              Enter this world <span>→</span>
            </Link>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section
          className="v2-fit"
          id="fit"
          data-reveal
          aria-labelledby="v2-fit-title"
        >
          <div className="v2-fit-copy">
            <p className="v2-eyebrow">Fit &amp; fabric</p>
            <h2 id="v2-fit-title">
              Heavyweight,
              <br />
              <em>quietly loud.</em>
            </h2>
            <p>
              A 480 GSM brushed-back fleece with a boxy body, dropped shoulder
              and a double-stitched neckline. The print is the only loud part.
            </p>
            <dl className="v2-specs">
              <div>
                <dt>Fabric</dt>
                <dd>80% cotton / 20% recycled polyester, brushed inside</dd>
              </div>
              <div>
                <dt>Weight</dt>
                <dd>480 GSM — holds its shape, layers over a tee</dd>
              </div>
              <div>
                <dt>Print</dt>
                <dd>Full-colour DTG back print, chest mark, no cracking</dd>
              </div>
              <div>
                <dt>Care</dt>
                <dd>Wash cold inside out, air dry, iron the reverse only</dd>
              </div>
            </dl>
          </div>

          <div className="v2-fit-table">
            <h3>Garment measurements</h3>
            <table>
              <caption className="v2-visually-hidden">
                Hoodie measurements in centimetres, laid flat
              </caption>
              <thead>
                <tr>
                  <th scope="col">Size</th>
                  <th scope="col">Chest</th>
                  <th scope="col">Length</th>
                  <th scope="col">Sleeve</th>
                </tr>
              </thead>
              <tbody>
                {SIZE_ROWS.map((row) => (
                  <tr key={row[0]}>
                    <th scope="row">{row[0]}</th>
                    <td>{row[1]} cm</td>
                    <td>{row[2]} cm</td>
                    <td>{row[3]} cm</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Measured flat, edge to edge. Between two sizes, take the larger
              one for the intended oversized fit.
            </p>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section
          className="v2-room"
          id="room"
          data-reveal
          aria-labelledby="v2-room-title"
        >
          <div className="v2-room-eye" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="v2-room-copy">
            <p className="v2-eyebrow">The room</p>
            <h2 id="v2-room-title">
              Step inside <em>the drop.</em>
            </h2>
            <p>
              A different kind of product page: the five worlds, one garment at
              a time, with the room's own light and sound. Same pieces, same
              prices — a slower way to choose one.
            </p>
            <button
              type="button"
              className="v2-btn v2-btn--solid"
              onClick={() => setWaiting(true)}
            >
              Enter the waiting room <span>→</span>
            </button>
            <p className="v2-room-note">
              Sound is opt-in. You can leave the room at any point.
            </p>
          </div>
        </section>

        <section
          className="v2-service"
          id="service"
          data-reveal
          aria-labelledby="v2-service-title"
        >
          <header className="v2-section-head">
            <div>
              <p className="v2-eyebrow">Service</p>
              <h2 id="v2-service-title">
                No surprises <em>at checkout.</em>
              </h2>
            </div>
          </header>

          <div className="v2-faq">
            {FAQ.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>

          <div className="v2-contact">
            <p>
              Still deciding? Send your height and usual size — we will tell you
              which one to take.
            </p>
            <Link className="v2-btn v2-btn--ghost" to="/v2/contact">
              Contact the studio
            </Link>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section
          className="v2-news"
          data-reveal
          aria-labelledby="v2-news-title"
        >
          <div>
            <p className="v2-eyebrow">Notes from the block</p>
            <h2 id="v2-news-title">
              New drops. <em>Good stories.</em>
            </h2>
            <p>One email before each release. No noise, no daily reminders.</p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setJoined(true);
            }}
          >
            <label>
              <span className="v2-visually-hidden">Email address</span>
              <input
                type="email"
                required
                placeholder="your@email.com"
                autoComplete="email"
              />
            </label>
            <button type="submit">Join the list</button>
            {joined && (
              <p role="status">
                You are on the list. (Demo storefront — no email is sent.)
              </p>
            )}
          </form>
        </section>
      </main>

      <footer className="v2-footer">
        <p className="v2-footer-brush" aria-hidden="true">
          CREWWW<sup>®</sup>
        </p>
        <div className="v2-footer-top">
          <div>
            <p className="v2-wordmark">
              CREWWW<sup>®</sup>
            </p>
            <p>Graphic fleece, made in small runs.</p>
          </div>
          <nav aria-label="Footer">
            <a href="#shop">Shop</a>
            <a href="#fit">Sizing</a>
            <Link to="/v2/shipping">Shipping</Link>
            <Link to="/v2/returns">Returns</Link>
            <Link to="/v2/contact">Contact</Link>
          </nav>
        </div>
        <div className="v2-footer-bottom">
          <img
            className="v2-footer-mark"
            src="/media/worlds/bubble-mark.webp"
            alt=""
            width={700}
            height={327}
            loading="lazy"
            aria-hidden="true"
          />
          <span>© CREWWW Studio 2026</span>
          <span>Cairo · Egypt</span>
          <span>Storefront v2</span>
        </div>
      </footer>

      {intro && (
        <div className="v2-intro" aria-hidden="true">
          <V2Loading label="Welcome to the frequency" />
        </div>
      )}

      <V2WaitingRoom open={waiting} onClose={() => setWaiting(false)} />
      <Bag open={bagOpen} onClose={() => setBagOpen(false)} />
    </div>
  );
}
