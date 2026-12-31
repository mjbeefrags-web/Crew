import { useState } from "react";
import { WorldSky } from "../ui/WorldSky";
import { Link } from "react-router-dom";
import { useSeo } from "../../lib/useSeo";
import { apiCommerceService } from "../../services/apiCommerceService";
import { Horizon } from "../horizon/Horizon";
import { FREE_STANDARD_FROM_MINOR, STANDARD_MINOR } from "../lib/delivery";
import { useAllProducts } from "../lib/catalog";
import { formatMinor } from "../lib/money";
import { EmptyHole } from "../ui/EmptyHole";
import { WorldDoors } from "../ui/WorldDoors";
import { HelpLinks } from "../ui/HelpLinks";
import "../styles/content.css";

/* ------------------------------------------------------------------ */
/* Delivery, returns, privacy, terms                                   */
/* ------------------------------------------------------------------ */

type PolicyKind = "delivery" | "returns" | "privacy" | "terms";

/** Fees are shown in the catalogue currency; the backend charges in minor units of it. */
function useCurrency() {
  const products = useAllProducts();
  return products.data?.[0]?.currency;
}

function DeliveryBody() {
  const currency = useCurrency();
  const fee = (minor: number) =>
    currency ? formatMinor(minor, currency) : "…";
  return (
    <>
      <p>We deliver in Egypt. Every order is paid in cash when it arrives.</p>
      <table className="table">
        <caption className="visually-hidden">Delivery charges</caption>
        <thead>
          <tr>
            <th scope="col">Method</th>
            <th scope="col">Charge</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Standard</th>
            <td>
              {fee(STANDARD_MINOR)}, free on orders of{" "}
              {fee(FREE_STANDARD_FROM_MINOR)} or more
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        The charge for your order is shown in the cart and at checkout before
        you place it.
      </p>
    </>
  );
}

const POLICIES: Record<
  PolicyKind,
  { title: string; description: string; body: () => React.ReactNode }
> = {
  delivery: {
    title: "Delivery",
    description: "CREW delivery charges and cash on delivery.",
    body: DeliveryBody,
  },
  returns: {
    title: "Returns and exchanges",
    description: "Returns and exchanges at CREW.",
    body: () => (
      <>
        <p>Our full returns policy is being finalised.</p>
        <p>
          If something is wrong with your order, contact us with your order
          reference and we’ll sort it out with you directly.
        </p>
      </>
    ),
  },
  privacy: {
    title: "Privacy & cookies",
    description: "What CREW stores about you, the cookies it uses, and why.",
    body: () => (
      <>
        <p>
          What the CREW website stores about you, why, who it’s shared with and
          how long it’s kept. Last updated 24 December 2026.
        </p>
        <h2>What we collect and why</h2>
        <p>
          <strong>When you order:</strong> your name, email, delivery address
          and phone, and the pieces you ordered — to deliver your order and
          contact you about it.
        </p>
        <p>
          <strong>When you make an account:</strong> your name, email, password
          (kept only as a secure hash), and any addresses or phone you save. If
          you use social sign-in, that provider shares your name and email.
        </p>
        <p>
          <strong>When you write to us or join the drop list:</strong> your
          message and email, so we can reply or tell you about the next drop.
        </p>
        <h2>Cookies this site uses</h2>
        <p>
          All first-party. We set no advertising or third-party tracking
          cookies. Each is HttpOnly and sent only over HTTPS.
        </p>
        <table className="table">
          <caption className="visually-hidden">Cookies this site uses</caption>
          <thead>
            <tr>
              <th scope="col">Cookie</th>
              <th scope="col">What it’s for</th>
              <th scope="col">Kept</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Sign-in</th>
              <td>keeps you signed in</td>
              <td>up to 14 days</td>
            </tr>
            <tr>
              <th scope="row">Cart</th>
              <td>
                remembers a guest cart and links your past orders to this
                browser
              </td>
              <td>30 days</td>
            </tr>
            <tr>
              <th scope="row">Sign-in handoff</th>
              <td>only during social sign-in, to keep it secure</td>
              <td>10 minutes</td>
            </tr>
          </tbody>
        </table>
        <h2>Your browser’s storage</h2>
        <p>
          We also keep a few things in your browser’s own storage: your cart and
          saved pieces, your display-quality preference, and a first-party count
          of visits CREW uses for its own insights. None of it is shared, and
          there are no third-party trackers.
        </p>
        <h2>Who we share it with</h2>
        <p>
          To run the shop we use a courier (Bosta) to deliver — it receives your
          name, address and phone; a mail service to send order, reply and
          password emails; and hosting providers that run the site and store its
          data. The checkout map uses OpenStreetMap for map tiles and to find an
          address from a pin you drop. We don’t sell your data.
        </p>
        <h2>How long we keep it</h2>
        <p>
          Orders and their payment records are kept as business records. Guest
          carts are cleared after 30 days, contact messages after a year, and
          our own visit insights after 180 days.
        </p>
        <h2>Your choices</h2>
        <p>
          To see, correct or delete what we hold about you,{" "}
          <Link className="link" to="/contact">
            contact us
          </Link>
          . You can clear these cookies and storage in your browser any time —
          the site still works, but you’ll be signed out and your guest cart
          forgotten.
        </p>
      </>
    ),
  },
  terms: {
    title: "Terms",
    description: "Terms of sale at CREW.",
    body: () => (
      <>
        <p>
          Our full terms of sale are being finalised. Until then, these are the
          basics:
        </p>
        <ul>
          <li>
            Prices, delivery charges and the total are shown before you place
            your order.
          </li>
          <li>
            Payment is cash on delivery, to the courier, when your order
            arrives.
          </li>
          <li>We deliver in Egypt.</li>
          <li>
            If you have a question about an order, contact us with your order
            reference.
          </li>
        </ul>
      </>
    ),
  },
};

export function PolicyPage({ kind }: { kind: PolicyKind }) {
  const policy = POLICIES[kind];
  const Body = policy.body;
  useSeo({
    title: `${policy.title} — CREW`,
    description: policy.description,
    path: `/${kind}`,
  });
  return (
    <div className="page prose-page">
      <header className="page-head">
        <h1>{policy.title}</h1>
      </header>
      <div className="help-split">
        <div className="prose">
          <Body />
        </div>
        <HelpLinks />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Saved, not found                                                    */
/* ------------------------------------------------------------------ */

/** Where the link in a drop email lands. The address is in the link. */
export function UnsubscribePage() {
  const [token] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash.slice(1),
  );
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  useSeo({
    title: "Unsubscribe — CREW",
    description: "Stop emails about CREW drops.",
    path: "/unsubscribe",
  });
  const stop = async () => {
    setState("busy");
    setError("");
    try {
      await apiCommerceService.unsubscribe(token);
      setState("done");
    } catch (cause) {
      setState("idle");
      setError(cause instanceof Error ? cause.message : "Try again.");
    }
  };
  return (
    <div className="page">
      <div className="state state--page">
        <EmptyHole things={["bubble", "tv-camera", "dreamer"]} />
        {state === "done" ? (
          <div role="status">
            <h1>You’re unsubscribed</h1>
            <p>
              We won’t email you about drops any more. Emails about your orders
              still arrive.
            </p>
          </div>
        ) : (
          <>
            <h1>Stop drop emails?</h1>
            <p>
              {token
                ? "You won’t hear about new drops. Emails about your orders still arrive."
                : "Open this page from the link at the bottom of a CREW email."}
            </p>
            {token && (
              <button
                type="button"
                className="btn btn--light"
                disabled={state === "busy"}
                onClick={() => void stop()}
              >
                {state === "busy" ? "Unsubscribing…" : "Unsubscribe"}
              </button>
            )}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function NotFoundPage() {
  useSeo({
    title: "Page not found — CREW",
    description: "This page doesn’t exist.",
    path: "/404",
  });
  return (
    <div className="page lost">
      {/* The page that isn't here: the CREW hole, lensing its own mark,
          under the worlds' moving sky. */}
      <Horizon
        className="lost-hole"
        ate
        backdrop={{ kind: "mark" }}
        placement={{ wide: [0.5, 0.55], narrow: [0.5, 0.55], size: 0.34 }}
        pointer
      />
      <WorldSky />
      <div className="state state--page lost-copy">
        <h1>This page fell into the black hole</h1>
        <p>The link may be old or mistyped. Nothing comes back out of there.</p>
        <div className="row row--centre">
          <Link className="btn btn--light" to="/">
            Go home
          </Link>
          <Link className="btn btn--line" to="/shop">
            Shop the collection
          </Link>
        </div>
      </div>
      <section className="lost-doors" aria-labelledby="lost-doors-title">
        <h2 id="lost-doors-title">These five doors do lead somewhere</h2>
        <WorldDoors />
      </section>
    </div>
  );
}
