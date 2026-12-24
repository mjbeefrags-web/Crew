import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { ProductSort } from "../../domain/service";
import { trackEvent } from "../../lib/insights";
import { useHydrated } from "../../lib/useHydrated";
import { useSeo } from "../../lib/useSeo";
import { productTitle } from "../data/editorial";
import {
  sortSizes,
  unitPrice,
  useAllProducts,
  useProductList,
} from "../lib/catalog";
import { ProductCard } from "../ui/ProductCard";
import { DropInColour } from "../ui/DropInColour";
import { ShopSky } from "../ui/ShopSky";
import { FeaturePlate, LineUp, PieceRail } from "../ui/ShopStage";
import "../styles/shop.css";

const SORTS: readonly { value: ProductSort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price, low to high" },
  { value: "price-desc", label: "Price, high to low" },
  { value: "name", label: "Name" },
];

const NO_PARAMS = new URLSearchParams();

const isSort = (value: string | null): value is ProductSort =>
  SORTS.some((item) => item.value === value);

export function ShopPage() {
  const [address, setParams] = useSearchParams();
  // The static page was built without filters: hydrate the same, then apply
  // the address's. Otherwise a shared filter link threw the page away and
  // drew it again (React error 418).
  const hydrated = useHydrated();
  const params = hydrated ? address : NO_PARAMS;
  const term = params.get("q") ?? "";
  const sort = isSort(params.get("sort"))
    ? (params.get("sort") as ProductSort)
    : "featured";
  const colour = params.get("colour") ?? "";
  const size = params.get("size") ?? "";
  const inStock = params.get("stock") === "1";
  const [draft, setDraft] = useState(term);
  const activeFilters = [colour, size, inStock].filter(Boolean).length;
  // Opens by itself when a shared link arrives with a search or filters set.
  const [panelOpen, setPanelOpen] = useState(
    activeFilters > 0 || Boolean(term),
  );
  useEffect(() => {
    if (activeFilters > 0 || term) setPanelOpen(true);
    // Only for the address the page was opened on.
  }, [hydrated]);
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

  // Sorting by price means nothing while everything costs the same.
  const pricesVary =
    new Set((everything.data ?? []).map((product) => unitPrice(product))).size >
    1;
  const sorts = SORTS.filter(
    (item) =>
      pricesVary || item.value === sort || !item.value.startsWith("price"),
  );

  useEffect(() => {
    if (term) trackEvent("search", { query: term });
  }, [term]);

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const narrowed = Boolean(term || activeFilters);
  // The editorial layout is for browsing the collection as curated; a search
  // or filter gets a plain, even grid that is quick to scan.
  const browsing = !narrowed && sort === "featured";
  const editorialView = browsing && items.length > 0;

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
  // Filtering from far down the page: bring the new results to you.
  const introRef = useRef<HTMLElement | null>(null);
  const shownKey = useRef(resultsKey);
  useEffect(() => {
    const before = shownKey.current;
    shownKey.current = resultsKey;
    if (!before || before === resultsKey || !introRef.current) return;
    const bar = document.querySelector<HTMLElement>(".shop-bar");
    if (editorialView || !bar) return;
    const top =
      introRef.current.getBoundingClientRect().bottom +
      window.scrollY -
      parseFloat(getComputedStyle(bar).top || "0");
    if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
  }, [resultsKey, editorialView]);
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
    <>
      <ShopSky view={`${resultsKey} ${items.length}`} />
      <div className="shop">
        <header className="shop-intro" ref={introRef}>
          <h1>Shop</h1>
          <p>
            Psychedelic Minds, Drop 02. Every piece is built around one
            full-colour back print.
          </p>
        </header>

        {(editorialView || (browsing && list.isPending)) && (
          <LineUp items={items} />
        )}

        <div className="shop-bar">
          {editorialView ? (
            <PieceRail items={items} />
          ) : (
            <span className="shop-bar-title">The collection</span>
          )}
          <button
            type="button"
            className="shop-refine"
            aria-expanded={panelOpen}
            aria-controls="shop-filters"
            onClick={togglePanel}
          >
            Filter<span className="shop-refine-more"> and search</span>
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
          <div className="shop-find">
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
            <label className="shop-sort">
              <span>Sort</span>
              <select
                value={sort}
                onChange={(event) =>
                  update({
                    sort:
                      event.target.value === "featured"
                        ? ""
                        : event.target.value,
                  })
                }
              >
                {sorts.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="filter">
            <legend>Colour</legend>
            <div className="filter-options">
              {colours.map(([name, value]) => (
                <button
                  key={name}
                  type="button"
                  className="chip"
                  aria-pressed={colour === name}
                  onClick={() =>
                    update({ colour: colour === name ? "" : name })
                  }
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

        <div
          className={`shop-status${editorialView ? " visually-hidden" : ""}`}
        >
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
          browsing ? null : (
            <ul className="grid shop-ghost" aria-hidden="true">
              {[0, 1, 2, 3].map((index) => (
                <li key={index} />
              ))}
            </ul>
          )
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
            <footer className="shop-end">
              <DropInColour title="Now pick one colour for all five">
                <Link className="btn btn--line" to="/looks">
                  See all five side by side
                </Link>
                <p>
                  Model photos are AI-generated. The print is the real artwork.
                </p>
              </DropInColour>
            </footer>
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
    </>
  );
}
