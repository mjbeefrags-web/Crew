import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link } from "react-router-dom";
import type { Product } from "../domain/product";
import { formatCurrency } from "../utils/formatCurrency";
import { psychedelicPieces } from "../data/psychedelic";
import { CollectionAtmosphere } from "./CollectionAtmosphere";

const PsychedelicField = lazy(() =>
  import("../scenes/PsychedelicField").then((module) => ({
    default: module.PsychedelicField,
  })),
);

type Props = {
  products: readonly Product[];
  onOpen: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  registerCard: (id: string, node: HTMLButtonElement | null) => void;
};

const mood = {
  a: psychedelicPieces[1].world.palette[0],
  b: psychedelicPieces[1].world.palette[1],
  c: psychedelicPieces[1].world.palette[2],
};

/**
 * Phone-first storefront: the products are the landing page. Two cards per row,
 * every scroll step transforms a card, the room's plasma breathes behind them,
 * and the last screen hands the visitor to the immersive drop room.
 */
export function PhoneShopLanding({
  products,
  onOpen,
  onQuickAdd,
  registerCard,
}: Props) {
  const rootRef = useRef<HTMLElement | null>(null);
  // Prerender has no window, so it cannot know the viewport. Start as false
  // and switch after hydration to avoid a React #418 mismatch.
  const [isPhone, setIsPhone] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(max-width: 720px)");
    const sync = () => setIsPhone(query.matches);
    sync();
    query.addEventListener?.("change", sync);
    return () => query.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    if (!isPhone) return undefined;
    const root = rootRef.current;
    if (!root) return undefined;
    const cards = [...root.querySelectorAll<HTMLElement>(".phone-shop-card")];
    let frame = 0;
    const apply = () => {
      frame = 0;
      const viewport = window.innerHeight;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const progress = Math.max(
          0,
          Math.min(1, (viewport - rect.top) / (viewport + rect.height * 0.45)),
        );
        card.style.setProperty("--reveal", progress.toFixed(3));
      }
      root.style.setProperty(
        "--shop-scroll",
        String(
          Math.max(0, Math.min(1, -root.getBoundingClientRect().top / 900)),
        ),
      );
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [products.length, isPhone]);

  if (!isPhone) return null;

  return (
    <section className="phone-shop" ref={rootRef} aria-label="Hoodie shop">
      <div className="phone-shop-backdrop" aria-hidden="true">
        <i />
        <i />
        <i />
        <CollectionAtmosphere />
        <Suspense fallback={null}>
          <PsychedelicField mood={mood} energy={0.55} accent={mood.a} />
        </Suspense>
      </div>
      <header className="phone-shop-heading">
        <p>
          THE FIRST RUN / {String(products.length).padStart(2, "0")} HOODIES
        </p>
        <h1>
          Find your <em>crew.</em>
        </h1>
        <p>Heavy fleece, expressive graphics, room to make it yours.</p>
      </header>

      <div className="phone-shop-grid">
        {products.map((product, index) => (
          <article
            className="phone-shop-card"
            key={product.id}
            style={{ "--card-index": index } as CSSProperties}
          >
            <div className="phone-shop-card-media">
              <button
                type="button"
                className="phone-shop-card-button"
                ref={(node) => registerCard(product.id, node)}
                onClick={() => onOpen(product)}
                aria-label={`Inspect ${product.name}`}
              >
                <img
                  src={product.imageUrl}
                  alt={`${product.name}, ${product.color}`}
                  width={500}
                  height={625}
                  loading={index < 2 ? "eager" : "lazy"}
                  decoding="async"
                />
                <span className="phone-shop-price">
                  {formatCurrency(product.price, product.currency)}
                </span>
                <span className="phone-shop-inspect">INSPECT ↗</span>
              </button>
              <button
                type="button"
                className="shop-add"
                aria-label={`Add ${product.name} to bag`}
                title="Quick add to bag"
                onClick={() => onQuickAdd(product)}
              >
                +
              </button>
            </div>
            <div className="phone-shop-meta">
              <h2>{product.name}</h2>
              <div className="phone-shop-swatches" aria-hidden="true">
                {product.colors.slice(0, 5).map((color) => (
                  <i
                    key={color.name}
                    title={color.name}
                    style={{ background: color.value }}
                  />
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="phone-shop-portal">
        <span>THE PRINT IS A DOOR</span>
        <h2>Go inside the hoodie.</h2>
        <p>
          Five designs. Five worlds. Pick one up and inspect it in the room.
        </p>
        <Link to="/drops/psychedelic-minds?entered=1">
          ENTER THE ROOM <span>↗</span>
        </Link>
      </div>
    </section>
  );
}
