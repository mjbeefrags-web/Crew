import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { catalogService, commerceService } from "../app/services";
import { ProductCard } from "../components/ProductCard";
import { API_MODE } from "../config/runtime";
import { FEATURES } from "../config/features";
import type { Product } from "../domain/product";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";

const RECENT_KEY = "crewww-recently-viewed";

const discoveryTones = ["sand", "clay", "plum", "amber", "sand"] as const;
const discovery = psychedelicPieces.map((piece, index) => ({
  label: `${piece.signal} / ${piece.name}`,
  route: `/drops/psychedelic-minds?piece=${piece.id}&entered=1`,
  image: psychedelicThumb(piece.artwork),
  tone: discoveryTones[index % discoveryTones.length],
}));

export function HomepageIntroSections() {
  const arrivals = useQuery({
    queryKey: ["home-arrivals"],
    queryFn: () => catalogService.listProducts({ newOnly: true, pageSize: 4 }),
  });
  const [recent, setRecent] = useState<Product[]>([]);
  useEffect(() => {
    if (!FEATURES.recentlyViewed) return;
    try {
      const ids = JSON.parse(
        window.localStorage.getItem(RECENT_KEY) ?? "[]",
      ) as string[];
      if (!ids.length) return;
      catalogService
        .listProducts({ pageSize: 24 })
        .then((page) => {
          const byId = new Map(page.items.map((p) => [p.id, p]));
          setRecent(ids.map((id) => byId.get(id)).filter(Boolean) as Product[]);
        })
        .catch(() => undefined);
    } catch {
      /* ignore */
    }
  }, []);
  return (
    <>
      {FEATURES.recentlyViewed && recent.length > 0 && (
        <section
          className="home-arrivals recently-viewed-home"
          data-reveal
          aria-labelledby="recently-viewed-title"
        >
          <div className="home-section-heading">
            <div>
              <p className="store-eyebrow">CONTINUE / WHERE YOU LEFT OFF</p>
              <h2 id="recently-viewed-title">
                Recently <em>viewed.</em>
              </h2>
            </div>
            <Link to="/shop" className="text-link">
              BACK TO THE EDIT ↗
            </Link>
          </div>
          <div className="store-product-grid home-product-rail">
            {recent.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}
      <section
        className="home-arrivals"
        data-reveal
        aria-labelledby="home-arrivals-title"
      >
        <div className="home-section-heading">
          <div>
            <p className="store-eyebrow">JUST LANDED / THE LATEST</p>
            <h2 id="home-arrivals-title">
              Fresh from
              <br />
              <em>the block.</em>
            </h2>
          </div>
          <Link to="/new-arrivals" className="text-link">
            SHOP NEW ARRIVALS ↗
          </Link>
        </div>
        {arrivals.data?.items.length ? (
          <div className="store-product-grid home-product-rail">
            {arrivals.data.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="home-loading">
            {arrivals.isError
              ? "THE NEW EDIT IS RESTING. VISIT THE FULL SHOP."
              : "THE NEW EDIT IS LOADING…"}
          </div>
        )}
      </section>
      <section
        className="home-category-discovery"
        data-reveal
        aria-label="Discover Crewww categories"
      >
        <div className="home-section-heading compact">
          <div>
            <p className="store-eyebrow">FOUR WAYS INTO THE WORLD</p>
            <h2>
              Find your <em>corner.</em>
            </h2>
          </div>
          <Link to="/shop" className="text-link">
            OPEN THE FULL EDIT ↗
          </Link>
        </div>
        <div className="home-category-grid">
          {discovery.map((item, index) => (
            <Link
              key={item.route}
              className={`home-category-tile category-tone-${item.tone}`}
              to={item.route}
            >
              <img
                className="home-category-image"
                src={item.image}
                alt=""
                loading="lazy"
                decoding="async"
              />
              <span>0{index + 1} / CREWWW</span>
              <h3>{item.label.split(" / ")[0]}</h3>
              <i>{item.label.split(" / ")[1]}</i>
              <b>EXPLORE ↗</b>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function HomepageStorySections() {
  const banners = [
    psychedelicPieces[0],
    psychedelicPieces[2],
    psychedelicPieces[4],
  ];
  return (
    <>
      {banners.map((piece, index) => (
        <section
          key={piece.id}
          className="home-drop-feature"
          data-reveal
          style={
            {
              "--banner-art": `url(${psychedelicThumb(piece.artwork)})`,
              "--banner-accent": piece.accent,
            } as CSSProperties
          }
        >
          <img
            className="home-drop-feature-image"
            src={psychedelicThumb(piece.artwork)}
            alt=""
            loading="lazy"
            decoding="async"
          />
          <div>
            <p className="store-eyebrow">
              CONCEPT 0{index + 1} / {piece.signal}
            </p>
            <h2>{piece.name}</h2>
            <p>{piece.line}</p>
            <Link
              className="text-link"
              to={`/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
            >
              ENTER THIS WORLD ↗
            </Link>
          </div>
          <span>{piece.world.name} / PSYCHEDELIC MINDS</span>
        </section>
      ))}
      <section className="home-brand-story" data-reveal>
        <div>
          <p className="store-eyebrow">WHO WE ARE / CREWWW</p>
          <h2>
            Find your people.
            <br />
            <em>Keep your own frequency.</em>
          </h2>
        </div>
        <div>
          <p>
            Five worlds, one wardrobe. Every print is a portal into a different
            state of mind. Pick the one that feels like you.
          </p>
          <Link className="text-link" to="/drops/psychedelic-minds">
            ENTER THE COLLECTION ↗
          </Link>
        </div>
        <span className="brand-story-mark" aria-hidden="true">
          C
        </span>
      </section>
    </>
  );
}

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      await commerceService.submitNewsletter(email);
      setMessage(
        API_MODE
          ? "Your address was saved by the local store API. Email delivery is not configured."
          : "Saved in this browser preview. No email service is connected.",
      );
      setEmail("");
    } catch {
      setMessage("The list could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id="newsletter" className="newsletter-section" data-reveal>
      <div>
        <p className="store-eyebrow">CREWWW / NOTES FROM THE BLOCK</p>
        <h2>
          When it moves,
          <br />
          <em>you’ll know.</em>
        </h2>
        <p>
          New pieces, picture notes and future drops. A quiet inbox, by design.
        </p>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="newsletter-email">YOUR EMAIL</label>
        <div>
          <input
            id="newsletter-email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={message.startsWith("Enter")}
            aria-describedby="newsletter-message newsletter-disclaimer"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
          <button type="submit" disabled={busy}>
            {busy ? "SAVING…" : "JOIN THE LIST ↗"}
          </button>
        </div>
        <p id="newsletter-disclaimer" className="newsletter-disclaimer">
          {API_MODE
            ? "Development API: address saved locally; no email is sent."
            : "Development preview: address is stored locally in this browser only."}
        </p>
        {message && (
          <p
            id="newsletter-message"
            className="form-message"
            role={
              message.startsWith("Enter") || message.startsWith("The list")
                ? "alert"
                : "status"
            }
          >
            {message}
          </p>
        )}
      </form>
    </section>
  );
}
