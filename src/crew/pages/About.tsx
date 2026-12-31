import { Link } from "react-router-dom";
import { useSeo } from "../../lib/useSeo";
import { ABOUT_OWNER_CONTENT } from "../data/about";
import { editorials } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { unitPrice, useAllProducts } from "../lib/catalog";
import { shipsFree } from "../lib/delivery";
import { FACTS } from "../lib/facts";
import { preloadProductPage } from "../lib/morph";
import { ShopSky } from "../ui/ShopSky";
import { Wobble } from "../ui/tricks";
import { worldOf } from "../world/laws";
import "../styles/about.css";

/**
 * About: out of the black hole, and out of a print. The page opens on the
 * hole; under it you are inside the spiral of Life in Scroll, and scrolling
 * pulls back until the whole hoodie hangs there. Then the five prints, how
 * ordering works, and the way into the shop.
 */

const OWNER = [
  ABOUT_OWNER_CONTENT.story,
  ABOUT_OWNER_CONTENT.making,
  ABOUT_OWNER_CONTENT.belief,
].filter((section): section is NonNullable<typeof section> => section !== null);

export function AboutPage() {
  useSeo({
    title: "About us — CREW",
    description:
      "CREW is psychedelic streetwear: garments built around one full-colour back print each.",
    path: "/about",
  });
  const free = shipsFree((useAllProducts().data ?? []).map(unitPrice));
  return (
    <>
      <ShopSky view="about" />
      <div className="ab">
        <section className="ab-open" aria-labelledby="ab-title">
          <Horizon
            className="ab-hole"
            ate
            backdrop={{ kind: "mark" }}
            placement={{ wide: [0.74, 0.5], narrow: [0.5, 0.32], size: 0.74 }}
          />
          {/* The heading still reads as one sentence. */}
          <h1 id="ab-title">
            <span>
              <Wobble text="CREW is " />
            </span>
            <span>
              <Wobble text="psychedelic " />
            </span>
            <span>
              <Wobble text="streetwear." />
            </span>
          </h1>
        </section>

        <section className="ab-back" aria-labelledby="ab-back-title">
          <div className="ab-stage">
            <div className="ab-hoodie">
              <img
                src="/images/about/hoodie.webp"
                alt="Life in Scroll on a petrol blue hoodie, from the back"
                width={1600}
                height={1600}
                decoding="async"
              />
              {/* The print over it in two layers, so the spiral can turn. */}
              <span className="ab-spiral">
                <img
                  src="/images/about/spiral.webp"
                  alt=""
                  width={1600}
                  height={1600}
                  decoding="async"
                />
              </span>
              <img
                className="ab-print"
                src="/images/about/print.webp"
                alt=""
                width={1748}
                height={2072}
                decoding="async"
              />
            </div>
            <div className="ab-words">
              <h2 id="ab-back-title">The print is the piece</h2>
              <p>
                Every CREW piece is built around one artwork, printed in full
                colour across the back. The print isn’t decoration on a hoodie.
                The hoodie is how you wear the print.
              </p>
            </div>
          </div>
        </section>

        {OWNER.map((section) => (
          <section key={section.heading} className="ab-owner">
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}

        <section className="ab-worlds" aria-labelledby="ab-worlds-title">
          <header>
            <h2 id="ab-worlds-title">Five prints, five worlds</h2>
            <p>
              Drop 02 is called Psychedelic Minds. Each hoodie has its own
              world, and you can walk into it.
            </p>
          </header>
          <ul>
            {editorials.map((piece) => (
              <li
                key={piece.slug}
                style={{ "--tint": piece.tint } as React.CSSProperties}
              >
                <Link
                  className="ab-world"
                  to={`/shop/${piece.slug}#world`}
                  onPointerEnter={() => void preloadProductPage()}
                >
                  <span className="ab-world-art">
                    <img
                      src={`/images/about/${worldOf(piece.slug)?.replace("mind", "world")}.webp`}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <strong>
                    <span className="visually-hidden">Enter </span>
                    {piece.world}
                  </strong>
                  <span>{piece.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="ab-order" aria-labelledby="ab-order-title">
          <h2 id="ab-order-title">How ordering works</h2>
          <ol>
            <li>
              <h3>Pick your hoodie</h3>
              <p>
                Choose a print, a colour and a size.{" "}
                <Link className="link" to="/contact">
                  Ask us about sizing
                </Link>{" "}
                if you’re between two.
              </p>
            </li>
            <li>
              <h3>Tell us where</h3>
              <p>
                {free
                  ? `Delivery is free anywhere in ${FACTS.deliveryCountry}.`
                  : `We deliver anywhere in ${FACTS.deliveryCountry}.`}{" "}
                You don’t need an account.{" "}
                <Link className="link" to="/delivery">
                  Delivery charges
                </Link>
              </p>
            </li>
            <li>
              <h3>Pay when it arrives</h3>
              <p>
                In cash, to the courier.{" "}
                <Link className="link" to="/returns">
                  Returns and exchanges
                </Link>
              </p>
            </li>
          </ol>
        </section>

        <section className="ab-close" aria-labelledby="ab-close-title">
          <h2 id="ab-close-title">Pick the world you’d wear</h2>
          <div className="row">
            <Link className="btn btn--light" to="/shop">
              Shop the collection
            </Link>
            <Link className="btn btn--line" to="/contact">
              Contact us
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
