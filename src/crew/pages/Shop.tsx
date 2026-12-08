import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Product } from "../../domain/product";
import type { ProductSort } from "../../domain/service";
import { trackEvent } from "../../lib/insights";
import { useSeo } from "../../lib/useSeo";
import {
  editorialFor,
  hasBakedLabel,
  photoFor,
  productTitle,
} from "../data/editorial";
import {
  isSoldOut,
  sortSizes,
  unitPrice,
  useAllProducts,
  useProductList,
} from "../lib/catalog";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import { Price } from "../ui/Price";
import { leadColour, ProductCard } from "../ui/ProductCard";
import { QuickBuy } from "../ui/QuickBuy";

const SORTS: readonly { value: ProductSort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price, low to high" },
  { value: "price-desc", label: "Price, high to low" },
  { value: "name", label: "Name" },
];

const isSort = (value: string | null): value is ProductSort =>
  SORTS.some((item) => item.value === value);

/** A piece in the default view, given the room its print deserves. Every
 *  hoodie gets one; they alternate sides so the run reads like spreads. */
/** The description without the print's line when it opens with it (the plate
 *  already shows that line as a quote). */
function afterLine(description: string, line: string | undefined) {
  if (!line) return description;
  const clean = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const words = clean(line);
  const sentences = description.split(/(?<=[.!?])\s+/);
  let taken = "";
  for (let index = 0; index < sentences.length; index += 1) {
    taken = clean(sentences.slice(0, index + 1).join(" "));
    if (taken === words)
      return sentences.slice(index + 1).join(" ") || description;
    if (!words.startsWith(taken)) break;
  }
  return description;
}

function FeaturePlate({
  product,
  index = 0,
}: {
  product: Product;
  index?: number;
}) {
  const first = index === 0;
  const editorial = editorialFor(product.slug);
  const [colour, setColour] = useState(() => leadColour(product));
  const photo = photoFor(product.slug, colour, product.imageUrl);
  const plateRef = useRef<HTMLElement | null>(null);
  const title = productTitle(product.name);
  const href = `/shop/${product.slug}`;
  const titleId = useId();
  const morph = useMorphLink();
  const go = {
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) =>
      morph(event, href, colour ? { colour } : undefined),
    onPointerEnter: () => void preloadProductPage(),
    onFocus: () => void preloadProductPage(),
  };
  return (
    <article
      ref={plateRef}
      className={`feature${index % 2 === 1 ? " feature--flip" : ""}`}
      aria-labelledby={titleId}
      style={
        {
          ...(editorial ? { "--tint": editorial.tint } : {}),
          "--i": Math.min(index, 6),
        } as React.CSSProperties
      }
    >
      {/* The title link is the one tab stop; the photo repeats it for pointers. */}
      <Link
        className="feature-photo"
        to={href}
        state={colour ? { colour } : undefined}
        tabIndex={-1}
        aria-hidden="true"
        data-morph-source=""
        {...go}
      >
        {/* Keyed by colourway: a new colour crossfades in. */}
        <span className="feature-frame" key={photo}>
          <img
            className={hasBakedLabel(photo) ? "photo--crop-label" : undefined}
            src={photo}
            alt=""
            width={800}
            height={1000}
            loading={first ? "eager" : "lazy"}
            fetchPriority={first ? "high" : "auto"}
            decoding="async"
          />
        </span>
        {isSoldOut(product) && <span className="card-flag">Sold out</span>}
      </Link>
      <div className="feature-copy">
        <span className="feature-no" aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </span>
        {editorial && <p className="feature-world">{editorial.world}</p>}
        <h2 id={titleId} className="feature-title">
          <Link to={href} {...go}>
            {title}
          </Link>
        </h2>
        {editorial?.line && (
          <p className="feature-line">
            <span className="visually-hidden">Printed on the garment: </span>“
            {editorial.line}”
          </p>
        )}
        {product.description && (
          <p className="feature-text">
            {afterLine(product.description, editorial?.line)}
          </p>
        )}
        <Price
          className="feature-price"
          amount={unitPrice(product)}
          currency={product.currency}
          compareAt={product.salePrice ? product.price : undefined}
        />
        <QuickBuy
          product={product}
          colour={colour}
          onColour={setColour}
          photo={() =>
            plateRef.current?.querySelector<HTMLImageElement>(
              ".feature-photo img",
            )
          }
        >
          <Link
            className="btn btn--line feature-cta"
            to={href}
            state={colour ? { colour } : undefined}
            {...go}
          >
            View
            <span className="visually-hidden"> {title}</span>
            <svg
              className="feature-cta-arrow"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path
                d="M3 8h9M8.5 4l4 4-4 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </QuickBuy>
        {editorial && (
          <img
            className="feature-art"
            src={editorial.artwork}
            alt={`The ${title} back print`}
            width={664}
            height={900}
            loading="lazy"
            decoding="async"
          />
        )}
      </div>
    </article>
  );
}

export function ShopPage() {
  const [params, setParams] = useSearchParams();
  const term = params.get("q") ?? "";
  const sort = isSort(params.get("sort"))
    ? (params.get("sort") as ProductSort)
    : "featured";
  const colour = params.get("colour") ?? "";
  const size = params.get("size") ?? "";
  const inStock = params.get("stock") === "1";
  const [draft, setDraft] = useState(term);
  const activeFilters = [colour, size, inStock].filter(Boolean).length;
  // Opens by itself when a shared link arrives with filters set.
  const [panelOpen, setPanelOpen] = useState(activeFilters > 0);
  // The panel stays in the page while its exit plays, then is hidden.
  const [panelClosing, setPanelClosing] = useState(false);
  const togglePanel = () => {
    if (!panelOpen) {
      setPanelClosing(false);
      setPanelOpen(true);
      return;
    }
    setPanelOpen(false);
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      setPanelClosing(true);
  };

  useSeo({
    title: "Shop — CREW",
    description:
      "Shop CREW: psychedelic streetwear hoodies with full-colour back prints. Search, filter by colour and size, and see live availability.",
    path: "/shop",
  });

  // Quick successive changes (a size, then a sort) must each build on the
  // last one. React Router's functional setSearchParams still starts from the
  // params of the last render, so the newest params are kept here instead.
  const latest = useRef(params);
  latest.current = params;
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(latest.current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    latest.current = next;
    setParams(next, { replace: true });
  };
  const clearAll = () => {
    setDraft("");
    setParams(sort === "featured" ? {} : { sort }, { replace: true });
  };

  // Typing filters as you go, but writes the URL only once typing pauses.
  useEffect(() => setDraft(term), [term]);
  useEffect(() => {
    if (draft === term) return undefined;
    const id = window.setTimeout(() => update({ q: draft.trim() }), 280);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const list = useProductList({
    term: term || undefined,
    sort,
    color: colour || undefined,
    size: size || undefined,
    inStock: inStock || undefined,
    pageSize: 48,
  });
  const everything = useAllProducts();
  const colours = useMemo(() => {
    const seen = new Map<string, string>();
    for (const product of everything.data ?? [])
      for (const item of product.colors) seen.set(item.name, item.value);
    return [...seen.entries()];
  }, [everything.data]);
  const sizes = useMemo(() => {
    const seen = new Set<string>();
    for (const product of everything.data ?? [])
      for (const value of product.sizes) seen.add(value);
    return sortSizes([...seen]);
  }, [everything.data]);

  useEffect(() => {
    if (term) trackEvent("search", { query: term });
  }, [term]);

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const narrowed = Boolean(term || activeFilters);
  // The editorial layout is for browsing the collection as curated; a search
  // or filter gets a plain, even grid that is quick to scan.
  const editorialView = !narrowed && sort === "featured" && items.length > 0;

  // When a search, filter or sort changes the results, the new set rises in,
  // staggered. Never on the first render: the page change already moved.
  // Keyed on the settled query and layout: while the next set is still on its
  // way (placeholder data) the old one keeps its key, so it never plays twice.
  const settledKey = useRef("");
  if (!list.isPlaceholderData && items.length > 0)
    settledKey.current = `${editorialView ? "plates" : "grid"}|${term}|${sort}|${colour}|${size}|${inStock}`;
  const resultsKey = settledKey.current;
  const firstKey = useRef<string | null>(null);
  if (firstKey.current === null && resultsKey) firstKey.current = resultsKey;
  const enter =
    firstKey.current !== null && firstKey.current !== resultsKey
      ? " results-enter"
      : "";
  const order = (index: number) =>
    ({ "--i": Math.min(index, 6) }) as React.CSSProperties;
  const example = everything.data?.[0]
    ? productTitle(everything.data[0].name)
    : "";

  const tokens: {
    key: string;
    label: string;
    clear: Record<string, string>;
  }[] = [
    ...(term ? [{ key: "q", label: `“${term}”`, clear: { q: "" } }] : []),
    ...(colour
      ? [{ key: "colour", label: colour, clear: { colour: "" } }]
      : []),
    ...(size
      ? [{ key: "size", label: `Size ${size}`, clear: { size: "" } }]
      : []),
    ...(inStock
      ? [{ key: "stock", label: "In stock", clear: { stock: "" } }]
      : []),
  ];

  return (
    <div className="shop">
      <header className="shop-intro">
        <h1>Shop</h1>
        <div className="shop-intro-text">
          <p>
            Psychedelic Minds, Drop 02. Every piece is built around one
            full-colour back print.
          </p>
          <Link className="link section-link" to="/looks">
            See all five side by side
          </Link>
        </div>
      </header>

      <div className="shop-bar">
        <form
          className="shop-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            update({ q: draft.trim() });
          }}
        >
          <label className="visually-hidden" htmlFor="shop-q">
            Search pieces
          </label>
          <input
            id="shop-q"
            type="search"
            name="q"
            value={draft}
            placeholder="Search pieces…"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            onChange={(event) => setDraft(event.target.value)}
          />
          {draft && (
            <button
              type="button"
              className="shop-search-clear"
              onClick={() => {
                setDraft("");
                update({ q: "" });
              }}
            >
              <span aria-hidden="true">×</span>
              <span className="visually-hidden">Clear search</span>
            </button>
          )}
        </form>
        <button
          type="button"
          className="shop-refine"
          aria-expanded={panelOpen}
          aria-controls="shop-filters"
          onClick={togglePanel}
        >
          Filter
          {activeFilters > 0 && (
            <span
              key={activeFilters}
              className="shop-refine-count"
              aria-hidden="true"
            >
              {activeFilters}
            </span>
          )}
          {activeFilters > 0 && (
            <span className="visually-hidden"> ({activeFilters} active)</span>
          )}
        </button>
        <label className="shop-sort">
          <span>Sort</span>
          <select
            value={sort}
            onChange={(event) =>
              update({
                sort:
                  event.target.value === "featured" ? "" : event.target.value,
              })
            }
          >
            {SORTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        id="shop-filters"
        className={`shop-filters${panelClosing ? " is-closing" : ""}`}
        hidden={!panelOpen && !panelClosing}
        inert={panelClosing || undefined}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && panelClosing)
            setPanelClosing(false);
        }}
      >
        <fieldset className="filter">
          <legend>Colour</legend>
          <div className="filter-options">
            {colours.map(([name, value]) => (
              <button
                key={name}
                type="button"
                className="chip"
                aria-pressed={colour === name}
                onClick={() => update({ colour: colour === name ? "" : name })}
              >
                <i style={{ background: value }} aria-hidden="true" />
                {name}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="filter">
          <legend>Size</legend>
          <div className="filter-options">
            {sizes.map((value) => (
              <button
                key={value}
                type="button"
                className="chip chip--size"
                aria-pressed={size === value}
                onClick={() => update({ size: size === value ? "" : value })}
              >
                {value}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="filter">
          <legend>Availability</legend>
          <div className="filter-options">
            <button
              type="button"
              className="chip"
              aria-pressed={inStock}
              onClick={() => update({ stock: inStock ? "" : "1" })}
            >
              In stock only
            </button>
          </div>
        </fieldset>
      </div>

      <div className="shop-status">
        <p className="shop-total" role="status" aria-live="polite">
          {list.isPending
            ? "Loading pieces…"
            : `${total} ${total === 1 ? "piece" : "pieces"}`}
        </p>
        {tokens.length > 0 && (
          <ul className="tokens" aria-label="Active filters">
            {tokens.map((token) => (
              <li key={token.key}>
                <button
                  type="button"
                  className="token"
                  onClick={() => {
                    if (token.key === "q") setDraft("");
                    update(token.clear);
                  }}
                >
                  {token.label}
                  <span aria-hidden="true">×</span>
                  <span className="visually-hidden">, remove</span>
                </button>
              </li>
            ))}
            {tokens.length > 1 && (
              <li>
                <button type="button" className="link" onClick={clearAll}>
                  Clear all
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {list.isError ? (
        <div className="state" role="alert">
          <h2>The shop could not load</h2>
          <p>Check your connection and try again.</p>
          <button
            type="button"
            className="btn btn--light"
            onClick={() => void list.refetch()}
          >
            Try again
          </button>
        </div>
      ) : list.isPending ? (
        <div className="shop-ghost" aria-hidden="true">
          <div className="feature feature--ghost">
            <span className="feature-photo" />
            <span className="feature-copy">
              <span className="ghost-line" />
              <span className="ghost-line ghost-line--title" />
              <span className="ghost-line ghost-line--short" />
            </span>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="state">
          <h2>
            {term
              ? `Nothing matches “${term}”`
              : "Nothing matches these filters"}
          </h2>
          <p>
            {term
              ? example
                ? `Try the name of a print, like “${example}”, or clear the search.`
                : "Try the name of a print, or clear the search."
              : "Try another colour or size, or clear the filters."}
          </p>
          <button
            type="button"
            className="btn btn--line"
            onClick={() => {
              setDraft("");
              setParams({}, { replace: true });
            }}
          >
            Show every piece
          </button>
        </div>
      ) : editorialView ? (
        <div
          key={resultsKey}
          className={`results${list.isPlaceholderData ? " is-busy" : ""}${enter}`}
        >
          {items.map((product, index) => (
            <FeaturePlate key={product.id} product={product} index={index} />
          ))}
        </div>
      ) : (
        <ul
          key={resultsKey}
          className={`grid results${list.isPlaceholderData ? " is-busy" : ""}${enter}`}
        >
          {items.map((product, index) => (
            <li key={product.id} style={order(index)}>
              <ProductCard
                product={product}
                priority={index < 2}
                colour={colour || undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
