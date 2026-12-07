import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import type { Product } from "../../domain/product";
import { psychedelicFrontViews } from "../../data/psychedelic";
import { trackEvent } from "../../lib/insights";
import { useSeo } from "../../lib/useSeo";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import { editorialFor, photoFor, productTitle } from "../data/editorial";
import {
  colourInStock,
  stockFor,
  unitPrice,
  useAllProducts,
  useProduct,
  variantFor,
} from "../lib/catalog";
import { EXPRESS_MINOR, FREE_STANDARD_FROM_MINOR, STANDARD_MINOR } from "../lib/delivery";
import { FACTS } from "../lib/facts";
import { formatMinor } from "../lib/money";
import { useCrewUi } from "../state/ui";
import { Dialog } from "../ui/Dialog";
import { Price } from "../ui/Price";
import { leadColour, ProductCard } from "../ui/ProductCard";

const World = lazy(() => import("./World").then((m) => ({ default: m.World })));

function galleryFor(product: Product, colour: string | undefined) {
  const editorial = editorialFor(product.slug);
  const title = productTitle(product.name);
  const shots: { src: string; alt: string; kind: "photo" | "art" }[] = [];
  const photo = photoFor(product.slug, colour, product.imageUrl);
  if (photo) shots.push({ src: photo, alt: `${title} in ${colour ?? product.color}, back`, kind: "photo" });
  if (editorial)
    shots.push({ src: editorial.artwork, alt: `${title} back print artwork`, kind: "art" });
  // The front with the CREW chest mark exists in Black only. front-right.webp
  // is a four-colour collage with baked-in labels, so it is not shown.
  const front = psychedelicFrontViews.find((src) => src.endsWith("front-left.webp"));
  if (front) shots.push({ src: front, alt: "CREW hoodie front with chest mark, shown in Black", kind: "photo" });
  for (const src of product.galleryUrls ?? [])
    if (!shots.some((shot) => shot.src === src))
      shots.push({ src, alt: `${title}, additional view`, kind: src.includes("/art/") || src.includes("print-plates") ? "art" : "photo" });
  return shots;
}

function Gallery({ product, colour }: { product: Product; colour?: string }) {
  const shots = galleryFor(product, colour);
  const track = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const element = track.current;
    if (!element) return undefined;
    const onScroll = () =>
      setIndex(Math.round(element.scrollLeft / Math.max(1, element.clientWidth)));
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="gallery">
      <div className="gallery-track" ref={track} tabIndex={0} aria-label="Product images">
        {shots.map((shot, position) => (
          <figure key={shot.src} className={`shot shot--${shot.kind}`}>
            <img
              src={shot.src}
              alt={shot.alt}
              width={shot.kind === "art" ? 664 : 800}
              height={shot.kind === "art" ? 900 : 800}
              loading={position === 0 ? "eager" : "lazy"}
              fetchPriority={position === 0 ? "high" : "auto"}
              decoding="async"
            />
          </figure>
        ))}
      </div>
      <p className="gallery-count" aria-hidden="true">
        {Math.min(index + 1, shots.length)} / {shots.length}
      </p>
    </div>
  );
}

function SizeGuide({ open, onClose, sizes }: { open: boolean; onClose: () => void; sizes: readonly string[] }) {
  return (
    <Dialog open={open} onClose={onClose} label="Size guide" variant="modal">
      <div className="paper-panel">
        <h2>Size guide</h2>
        {FACTS.measurements ? (
          <table className="table">
            <thead>
              <tr><th>Size</th><th>Chest (cm)</th><th>Length (cm)</th><th>Sleeve (cm)</th></tr>
            </thead>
            <tbody>
              {FACTS.measurements.map((row) => (
                <tr key={row.size}><td>{row.size}</td><td>{row.chestCm}</td><td>{row.lengthCm}</td><td>{row.sleeveCm}</td></tr>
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
              Not sure which size to choose? <Link to="/contact" onClick={onClose}>Ask us</Link> and
              we will help before you order.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}

function Buy({ product }: { product: Product }) {
  const [colour, setColour] = useState<string | undefined>(() => leadColour(product));
  const [size, setSize] = useState<string>("");
  const [error, setError] = useState("");
  const [guide, setGuide] = useState(false);
  const [world, setWorld] = useState(false);
  const sizesRef = useRef<HTMLFieldSetElement | null>(null);
  const add = useCommerceStore((state) => state.addCartLine);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const user = useAuthStore((state) => state.user);
  const openCart = useCrewUi((state) => state.openCart);
  const editorial = editorialFor(product.slug);
  const title = productTitle(product.name);
  const saved = wishlist.includes(product.id);
  const stock = size ? stockFor(product, colour, size) : undefined;

  useEffect(() => {
    setColour(leadColour(product));
    setSize("");
    setError("");
  }, [product]);
  useEffect(() => {
    trackEvent("product_view", { productId: product.id, productSlug: product.slug });
  }, [product.id, product.slug]);

  const submit = () => {
    if (!size) {
      setError("Choose a size to add this piece to your cart.");
      sizesRef.current?.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus();
      return;
    }
    if (stock === 0) {
      setError("That size is sold out in this colour.");
      return;
    }
    setError("");
    const sku = variantFor(product, colour, size)?.sku;
    add({
      productId: product.id,
      size,
      color: colour ?? product.color,
      quantity: 1,
      sku,
    });
    trackEvent("add_to_bag", { productId: product.id, productSlug: product.slug, sku });
    openCart();
  };

  return (
    <div className="buy">
      <div className="pdp-gallery-col">
        <Gallery product={product} colour={colour} />
      </div>
      <div className="buy-col">
        <div className="buy-sticky">
          {editorial && <p className="buy-world">{editorial.world}</p>}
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
              Colour <span>{colour}</span>
            </legend>
            <div className="opt-colours">
              {product.colors.map((item) => {
                const available = colourInStock(product, item.name);
                return (
                  <label key={item.name} className="colour" title={item.name}>
                    <input
                      type="radio"
                      name="colour"
                      value={item.name}
                      checked={colour === item.name}
                      onChange={() => {
                        setColour(item.name);
                        setError("");
                      }}
                    />
                    <i style={{ background: item.value }} data-out={available ? undefined : ""} />
                    <span className="visually-hidden">
                      {item.name}
                      {available ? "" : ", sold out"}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="opt" ref={sizesRef} aria-describedby={error ? "buy-error" : undefined}>
            <legend>
              Size {size && <span>{size}</span>}
              <button type="button" className="link opt-guide" onClick={() => setGuide(true)}>
                Size guide
              </button>
            </legend>
            <div className="opt-sizes">
              {product.sizes.map((value) => {
                const count = stockFor(product, colour, value);
                const out = count === 0;
                return (
                  <label key={value} className="size" data-out={out ? "" : undefined}>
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

          {stock !== undefined && stock > 0 && stock <= 3 && (
            <p className="buy-stock">Only {stock} left in {size}.</p>
          )}
          {error && (
            <p id="buy-error" className="field-error" role="alert">
              {error}
            </p>
          )}

          <div className="buy-actions">
            <button type="button" className="btn btn--light btn--wide" onClick={submit}>
              Add to cart
            </button>
            {API_MODE && !user ? (
              <Link className="btn btn--line" to="/login" state={{ from: `/shop/${product.slug}` }}>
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
          <p className="buy-note">
            Delivery in {FACTS.deliveryCountry}. Pay in cash when it arrives.
          </p>

          <div className="acc">
            <details open>
              <summary>Description</summary>
              <p>{product.description}</p>
            </details>
            <details>
              <summary>Material and care</summary>
              {FACTS.fabric ? <p>{FACTS.fabric}</p> : (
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
                Available in {product.sizes.join(", ")}.{" "}
                {FACTS.measurements
                  ? "See the size guide for measurements."
                  : "Measurements are still being confirmed."}
              </p>
            </details>
            <details>
              <summary>Delivery and returns</summary>
              <p>
                Standard delivery is {formatMinor(STANDARD_MINOR, product.currency)}, free on orders from{" "}
                {formatMinor(FREE_STANDARD_FROM_MINOR, product.currency)}. Express delivery is{" "}
                {formatMinor(EXPRESS_MINOR, product.currency)}. You pay in cash on delivery.
              </p>
              <p>
                {FACTS.returns ?? "Returns terms are being finalised. Questions about an order? Contact us."}
              </p>
              <Link to="/delivery">Delivery details</Link>
            </details>
          </div>

          {editorial && (
            <button type="button" className="world-open" onClick={() => setWorld(true)}>
              <span>Enter its world</span>
              <small>{editorial.world}</small>
            </button>
          )}
        </div>
      </div>
      <SizeGuide open={guide} onClose={() => setGuide(false)} sizes={product.sizes} />
      {editorial && world && (
        <Suspense fallback={null}>
          <World
            editorial={editorial}
            onClose={() => setWorld(false)}
            onChooseSize={() => {
              setWorld(false);
              window.setTimeout(
                () => sizesRef.current?.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus(),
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
  const related = useMemo(
    () => (all.data ?? []).filter((item) => item.slug !== slug).slice(0, 4),
    [all.data, slug],
  );

  const title = product ? productTitle(product.name) : editorial?.title ?? "Piece";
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
      image: [photoFor(product.slug, leadColour(product), product.imageUrl), editorial?.artwork].filter(Boolean),
      brand: { "@type": "Brand", name: "CREW" },
      sku: product.variants?.[0]?.sku,
      offers: {
        "@type": "Offer",
        price: unitPrice(product).toFixed(2),
        priceCurrency: product.currency,
        availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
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
                  <figure className="shot shot--art">
                    <img src={editorial.artwork} alt={`${editorial.title} back print artwork`} width={664} height={900} />
                  </figure>
                </div>
              </div>
            )}
          </div>
          <div className="buy-col">
            <div className="buy-sticky">
              {editorial && <p className="buy-world">{editorial.world}</p>}
              <h1 className="buy-title">{editorial?.title ?? "Loading"}</h1>
              <span className="price price--pending" aria-hidden="true" />
              <p role="status" className="visually-hidden">Loading price and sizes</p>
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
        <button type="button" className="btn btn--light" onClick={() => void query.refetch()}>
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
    <div className="pdp" style={editorial ? { ["--tint" as string]: editorial.tint } : undefined}>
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
