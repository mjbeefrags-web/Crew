import { useEffect, useRef, useState, type FormEvent } from "react";
import { WorldSky } from "../ui/WorldSky";
import { Link } from "react-router-dom";
import { commerceService } from "../../app/services";
import { API_MODE } from "../../config/runtime";
import { useSeo } from "../../lib/useSeo";
import { apiCommerceService } from "../../services/apiCommerceService";
import { useCommerceStore } from "../../state/commerceStore";
import { psychedelicThumb } from "../../data/psychedelic";
import { ABOUT_OWNER_CONTENT } from "../data/about";
import { editorials } from "../data/editorial";
import { Horizon } from "../horizon/Horizon";
import { FACTS } from "../lib/facts";
import { FREE_STANDARD_FROM_MINOR, STANDARD_MINOR } from "../lib/delivery";
import { useAllProducts } from "../lib/catalog";
import { formatMinor } from "../lib/money";
import { EarthMoon } from "../ui/EarthMoon";
import { SolarSystem } from "../ui/SpaceCrew";
import { Marquee, TiltPlate, useCursorPreview, Wobble } from "../ui/tricks";
import { ProductCard } from "../ui/ProductCard";
import { EmptyHole } from "../ui/EmptyHole";
import { PageThing } from "../ui/PageThing";
import { WorldDoors } from "../ui/WorldDoors";
import { HelpLinks } from "../ui/HelpLinks";
import { ShopSky } from "../ui/ShopSky";
import { worldOf } from "../world/scene";
import "../styles/content.css";

/** Cut-outs from the lead print round its plate on About: where each sits
 *  (% of the plate), its size, and where in the strip of cut-outs. */
const PLATE_POPS = [
  { at: 0, x: -14, y: 4, size: 26, spin: -18 },
  { at: 20, x: 84, y: -6, size: 22, spin: 16 },
  { at: 40, x: -18, y: 56, size: 30, spin: 12, back: true },
  { at: 60, x: 86, y: 48, size: 26, spin: -14 },
  { at: 80, x: 30, y: -12, size: 18, spin: 22, back: true },
  { at: 100, x: 58, y: 84, size: 20, spin: -20 },
] as const;

/* ------------------------------------------------------------------ */
/* About                                                               */
/* ------------------------------------------------------------------ */

export function AboutPage() {
  useSeo({
    title: "About us — CREW",
    description:
      "CREW is psychedelic streetwear: garments built around one full-colour back print each.",
    path: "/about",
  });
  const lead = editorials[0];
  const preview = useCursorPreview();
  const owner = [
    ABOUT_OWNER_CONTENT.story,
    ABOUT_OWNER_CONTENT.making,
    ABOUT_OWNER_CONTENT.belief,
  ].filter(
    (section): section is NonNullable<typeof section> => section !== null,
  );
  const leadWorld = lead ? worldOf(lead.slug) : null;
  return (
    <>
      <ShopSky view="about" />
      <div className="about">
        <section className="about-open" aria-labelledby="about-title">
          <Horizon
            className="about-mark"
            backdrop={{ kind: "mark" }}
            placement={{ wide: [0.78, 0.5], narrow: [0.72, 0.3], size: 0.5 }}
          />
          {/* The rest of the solar system, orbiting the black hole above.
            Positioned with the same fractions as the hole (see .about-sol). */}
          <div className="about-sol" aria-hidden="true">
            <SolarSystem sun={false} earth className="sol--about" />
          </div>
          {/* Each line rises in turn; the heading still reads as one sentence. */}
          <h1 id="about-title" className="about-title">
            <span className="about-title-line">
              <Wobble text="CREW is " />
            </span>
            <span className="about-title-line">
              <Wobble text="psychedelic " />
            </span>
            <span className="about-title-line">
              <Wobble text="streetwear." />
            </span>
          </h1>
        </section>

        <section
          className="about-print"
          aria-labelledby="about-print-title"
          data-nova-arrive=""
          style={
            lead ? ({ "--tint": lead.tint } as React.CSSProperties) : undefined
          }
        >
          {lead && (
            <TiltPlate className="about-plate">
              {leadWorld && (
                <span className="about-pops" aria-hidden="true">
                  {PLATE_POPS.map((pop) => (
                    <span
                      key={pop.at}
                      className={`about-pop${"back" in pop ? " about-pop--back" : ""}`}
                      style={
                        {
                          "--x": `${pop.x}%`,
                          "--y": `${pop.y}%`,
                          "--size": `${pop.size}%`,
                          "--spin": `${pop.spin}deg`,
                          "--in-x": `${((50 - pop.x - pop.size / 2) / pop.size) * 100}%`,
                          "--in-y": `${((45 - pop.y - pop.size / 2) / pop.size) * 100}%`,
                        } as React.CSSProperties
                      }
                    >
                      <img
                        src={`/images/pops/${leadWorld}.webp`}
                        style={{ objectPosition: `${pop.at}% 0` }}
                        alt=""
                        width={224}
                        height={224}
                        loading="lazy"
                        decoding="async"
                      />
                    </span>
                  ))}
                </span>
              )}
              <img
                src={lead.artwork}
                alt={`The ${lead.title} back print`}
                width={664}
                height={900}
                loading="lazy"
                decoding="async"
              />
              <figcaption>
                {lead.title}, printed full size across the back.
              </figcaption>
            </TiltPlate>
          )}
          <div className="about-print-copy">
            <h2 id="about-print-title">The print is the piece</h2>
            <p>
              Every CREW piece is built around one artwork, printed in full
              colour across the back of the garment. The print isn’t decoration
              on a hoodie; the hoodie is how you wear the print.
            </p>
            {lead?.line && (
              <blockquote className="about-quote">
                <p>“{lead.line}”</p>
                <footer>Printed under {lead.title}</footer>
              </blockquote>
            )}
          </div>
        </section>

        <Marquee
          items={[
            "Psychedelic Minds",
            "Drop 02",
            "Five prints",
            "Five worlds",
            "Full colour across the back",
          ]}
        />

        {owner.map((section) => (
          <section key={section.heading} className="about-owner">
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}

        <section
          className="about-index"
          aria-labelledby="about-index-title"
          data-preview-host=""
          {...preview.list}
        >
          {preview.preview}
          <header className="about-index-head">
            <h2 id="about-index-title">Psychedelic Minds</h2>
            <p>
              The current collection is Drop 02, Psychedelic Minds: five
              hoodies, five prints, each a world of its own.
            </p>
          </header>
          <ol className="index">
            {editorials.map((piece) => (
              <li
                key={piece.slug}
                style={{ "--tint": piece.tint } as React.CSSProperties}
              >
                <Link
                  className="index-row"
                  to={`/shop/${piece.slug}`}
                  {...preview.item(psychedelicThumb(piece.artwork))}
                >
                  <span className="index-no" aria-hidden="true">
                    {piece.slug.match(/^mind-(\d+)/)?.[1] ?? ""}
                  </span>
                  <img
                    src={psychedelicThumb(piece.artwork)}
                    alt=""
                    width={120}
                    height={162}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="index-name">{piece.title}</span>
                  <span className="index-world">{piece.world}</span>
                  <span className="index-line">“{piece.line}”</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="about-order" aria-labelledby="about-order-title">
          <h2 id="about-order-title">Ordering</h2>
          <p>
            We deliver in Egypt and you pay in cash when your order arrives. You
            can check out as a guest or with an account.
          </p>
          <p className="about-order-links">
            <Link className="link" to="/delivery">
              Delivery charges
            </Link>
            <Link className="link" to="/returns">
              Returns and exchanges
            </Link>
          </p>
        </section>

        <section
          className="about-close"
          aria-labelledby="about-close-title"
          data-nova-arrive=""
        >
          {/* The five prints, fanned: they spread as the section arrives. */}
          <div className="about-fan" aria-hidden="true">
            {editorials.map((piece, index) => (
              <img
                key={piece.slug}
                src={psychedelicThumb(piece.artwork)}
                alt=""
                width={120}
                height={162}
                loading="lazy"
                decoding="async"
                style={
                  {
                    "--k": index - (editorials.length - 1) / 2,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          <h2 id="about-close-title">Pick the world you’d wear.</h2>
          <div className="row">
            <Link className="btn btn--light about-cta" to="/shop">
              Shop the collection
            </Link>
            <Link className="btn btn--line" to="/contact">
              Contact us
            </Link>
          </div>
          <WorldDoors />
        </section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Contact                                                             */
/* ------------------------------------------------------------------ */

/** Sent as the API's free-text topic (2 to 80 characters). */
const TOPICS = [
  { value: "order", label: "An order" },
  { value: "sizing", label: "Sizing" },
  { value: "returns", label: "Returns or exchanges" },
  { value: "collaboration", label: "Collaborations" },
  { value: "general", label: "Something else" },
] as const;
type Topic = (typeof TOPICS)[number]["value"];

/** What looks over the top of the form for each. */
const TOPIC_THINGS: Record<Topic, string> = {
  order: "planet",
  sizing: "eye",
  returns: "vinyl",
  collaboration: "cassette",
  general: "bubble",
};
const NEEDS_REFERENCE: readonly Topic[] = ["order", "returns"];
const MESSAGE_MAX = 4000;

type ContactErrors = Partial<Record<"name" | "email" | "message", string>>;

export function ContactPage() {
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );
  const [topic, setTopic] = useState<Topic>("general");
  const [length, setLength] = useState(0);
  const [sentTo, setSentTo] = useState("");
  const doneRef = useRef<HTMLHeadingElement | null>(null);
  useSeo({
    title: "Contact us — CREW",
    description:
      "Send CREW a message about an order, sizing, a collaboration or anything else.",
    path: "/contact",
  });

  useEffect(() => {
    if (status === "sent") doneRef.current?.focus();
  }, [status]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The keyboard shortcut can fire while the button is disabled.
    if (status === "sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const found: ContactErrors = {};
    if (!value("name")) found.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("email")))
      found.email = "Enter an email address like name@example.com.";
    if (value("message").length < 10)
      found.message = "Write at least 10 characters so we can help.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setStatus("sending");
    try {
      const reference = NEEDS_REFERENCE.includes(topic) ? value("order") : "";
      await commerceService.submitContact({
        name: value("name"),
        email: value("email"),
        topic,
        message: reference
          ? `Order reference: ${reference}\n\n${value("message")}`
          : value("message"),
      });
      setSentTo(value("email"));
      setStatus("sent");
      form.reset();
      setLength(0);
    } catch {
      setStatus("error");
    }
  };

  const fieldProps = (name: keyof ContactErrors) => ({
    id: `c-${name}`,
    name,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `c-${name}-error` : undefined,
  });
  const fieldError = (name: keyof ContactErrors) =>
    errors[name] && (
      <p id={`c-${name}-error`} className="field-error">
        {errors[name]}
      </p>
    );

  return (
    <>
      <ShopSky view="contact" />
      <div className="contact">
        <header className="contact-hero">
          <div className="contact-hero-text">
            <p className="contact-kicker">
              <span aria-hidden="true" className="contact-kicker-dot" />
              Open channel
            </p>
            <h1>Contact us</h1>
            <p className="lede">
              Questions about an order, sizing or anything else. We reply by
              email.
            </p>
          </div>
          <EarthMoon />
        </header>
        <div className="contact-intro">
          <dl className="contact-facts">
            <div>
              <dt>Replies</dt>
              <dd>By email, to the address you give in the form.</dd>
            </div>
            {FACTS.contact.email && (
              <div>
                <dt>Email</dt>
                <dd>
                  <a className="link" href={`mailto:${FACTS.contact.email}`}>
                    {FACTS.contact.email}
                  </a>
                </dd>
              </div>
            )}
            {FACTS.contact.phone && (
              <div>
                <dt>Phone</dt>
                <dd>
                  <a
                    className="link"
                    href={`tel:${FACTS.contact.phone.replace(/\s/g, "")}`}
                  >
                    {FACTS.contact.phone}
                  </a>
                </dd>
              </div>
            )}
            <div>
              <dt>About an order</dt>
              <dd>
                <Link className="link" to="/find-order">
                  Find your order
                </Link>{" "}
                to see where it is. If you write to us, add its reference.
              </dd>
            </div>
            <div>
              <dt>Before you write</dt>
              <dd>
                <Link className="link" to="/delivery">
                  Delivery charges
                </Link>{" "}
                and{" "}
                <Link className="link" to="/returns">
                  returns
                </Link>{" "}
                may already answer it.
              </dd>
            </div>
          </dl>
        </div>

        {status === "sent" ? (
          <div
            className="contact-panel contact-done"
            role="status"
            data-nova-arrive=""
          >
            <svg
              className="contact-done-mark"
              width="48"
              height="48"
              viewBox="0 0 48 48"
              aria-hidden="true"
            >
              <circle
                cx="24"
                cy="24"
                r="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                pathLength={1}
              />
              <path
                d="M14 24.5l7 7 13-14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
              />
            </svg>
            <PageThing className="contact-thing" name="bubble" />
            <h2 ref={doneRef} tabIndex={-1}>
              Message sent
            </h2>
            <p>
              {API_MODE
                ? `We’ve got your message and will reply to ${sentTo}.`
                : "Preview build: the message was kept in this browser and nobody at CREW received it."}
            </p>
            <button
              type="button"
              className="btn btn--line-dark"
              onClick={() => setStatus("idle")}
            >
              Send another message
            </button>
          </div>
        ) : (
          <form
            className="contact-panel contact-form"
            data-nova-arrive=""
            onSubmit={(event) => void submit(event)}
            noValidate
            aria-busy={status === "sending"}
          >
            <PageThing
              key={topic}
              className="contact-thing"
              name={TOPIC_THINGS[topic]}
            />
            <fieldset className="topics">
              <legend>What’s it about?</legend>
              <div className="topic-options">
                {TOPICS.map((item) => (
                  <label key={item.value} className="topic">
                    <input
                      type="radio"
                      name="topic"
                      value={item.value}
                      checked={topic === item.value}
                      onChange={() => setTopic(item.value)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field-grid">
              <div className={`field${errors.name ? " field--error" : ""}`}>
                <label htmlFor="c-name">Name</label>
                <input {...fieldProps("name")} autoComplete="name" required />
                {fieldError("name")}
              </div>
              <div className={`field${errors.email ? " field--error" : ""}`}>
                <label htmlFor="c-email">Email</label>
                <input
                  {...fieldProps("email")}
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  required
                />
                {fieldError("email")}
              </div>
              {NEEDS_REFERENCE.includes(topic) && (
                <div className="field span-2">
                  <label htmlFor="c-order">
                    Order reference{" "}
                    <span className="field-optional">(optional)</span>
                  </label>
                  <input
                    id="c-order"
                    name="order"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              )}
            </div>
            <div className={`field${errors.message ? " field--error" : ""}`}>
              <span className="field-head">
                <label htmlFor="c-message">Message</label>
                <span className="field-count" aria-hidden="true">
                  {length.toLocaleString("en")} /{" "}
                  {MESSAGE_MAX.toLocaleString("en")}
                </span>
              </span>
              <textarea
                {...fieldProps("message")}
                rows={7}
                maxLength={MESSAGE_MAX}
                onChange={(event) => setLength(event.target.value.length)}
                onKeyDown={(event) => {
                  // Ctrl+Enter / Cmd+Enter sends, as in most message boxes.
                  if (
                    event.key === "Enter" &&
                    (event.ctrlKey || event.metaKey)
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                required
              />
              {fieldError("message")}
            </div>
            {status === "error" && (
              <p className="form-error" role="alert">
                Your message didn’t send. Nothing you wrote was lost: check your
                connection and send it again.
              </p>
            )}
            <button
              className="btn btn--dark contact-send"
              type="submit"
              disabled={status === "sending"}
            >
              {status === "sending" ? "Sending…" : "Send message"}
            </button>
          </form>
        )}

        <section className="contact-routes" aria-labelledby="contact-routes">
          <h2 id="contact-routes" className="contact-section-title">
            Fastest way to an answer
          </h2>
          <ul className="contact-route-list">
            {CONTACT_ROUTES.map((route, index) => (
              <li key={route.title}>
                {"to" in route ? (
                  <Link className="contact-route" to={route.to}>
                    <ContactRouteBody route={route} index={index} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="contact-route"
                    onClick={() => askAbout(route.topic)}
                  >
                    <ContactRouteBody route={route} index={index} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="contact-next" aria-labelledby="contact-next">
          <h2 id="contact-next" className="contact-section-title">
            What happens next
          </h2>
          <ol className="contact-steps">
            <li>
              <strong>You send it</strong>
              <span>
                Pick a topic so it reaches the right place. For an order, add
                its reference.
              </span>
            </li>
            <li>
              <strong>We read it</strong>
              <span>Your message goes straight to the CREW team.</span>
            </li>
            <li>
              <strong>We reply by email</strong>
              <span>To the address you gave in the form.</span>
            </li>
          </ol>
        </section>

        <section className="contact-faq" aria-labelledby="contact-faq">
          <h2 id="contact-faq" className="contact-section-title">
            Quick answers
          </h2>
          <div className="contact-faq-list">
            <details>
              <summary>How do I pay?</summary>
              <p>
                {FACTS.payment}. You pay the courier when your hoodie arrives,
                no card needed online.
              </p>
            </details>
            <details>
              <summary>Where do you deliver?</summary>
              <p>
                Anywhere in {FACTS.deliveryCountry}. Charges and free delivery
                are on the{" "}
                <Link className="link" to="/delivery">
                  delivery page
                </Link>
                .
              </p>
            </details>
            <details>
              <summary>Where is my order reference?</summary>
              <p>
                On your confirmation page, and under{" "}
                <Link className="link" to="/account/orders">
                  Orders
                </Link>{" "}
                in your account.
              </p>
            </details>
            <details>
              <summary>Can I return or exchange a piece?</summary>
              <p>
                See{" "}
                <Link className="link" to="/returns">
                  returns
                </Link>{" "}
                for how it works, or{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => askAbout("returns")}
                >
                  write to us about it
                </button>
                .
              </p>
            </details>
            <details>
              <summary>Do you collaborate with artists and creators?</summary>
              <p>
                Tell us who you are and what you have in mind:{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => askAbout("collaboration")}
                >
                  start a collaboration message
                </button>
                .
              </p>
            </details>
          </div>
        </section>
      </div>
    </>
  );

  /** Pick a topic and bring the form up, ready to type. */
  function askAbout(next: Topic) {
    setTopic(next);
    if (status === "sent") setStatus("idle");
    window.requestAnimationFrame(() => {
      const form = document.querySelector<HTMLFormElement>(".contact-form");
      form?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
      form?.querySelector<HTMLInputElement>("#c-name")?.focus({
        preventScroll: true,
      });
    });
  }
}

type ContactRoute =
  | { title: string; text: string; to: string }
  | { title: string; text: string; topic: Topic };

const CONTACT_ROUTES: readonly ContactRoute[] = [
  {
    title: "Track an order",
    text: "Your reference and mobile number show where it is.",
    to: "/find-order",
  },
  {
    title: "Ask about sizing",
    text: "Tell us your usual size and the piece you like.",
    topic: "sizing",
  },
  {
    title: "Delivery",
    text: "Where we deliver, what it costs, when it’s free.",
    to: "/delivery",
  },
  {
    title: "Collaborate",
    text: "Artists, creators, stores: pitch us an idea.",
    topic: "collaboration",
  },
];

function ContactRouteBody({
  route,
  index,
}: {
  route: ContactRoute;
  index: number;
}) {
  return (
    <>
      <span className="contact-route-n" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <strong className="contact-route-title">{route.title}</strong>
      <span className="contact-route-text">{route.text}</span>
      <span className="contact-route-go" aria-hidden="true">
        {"to" in route ? "→" : "↓"}
      </span>
    </>
  );
}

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

export function SavedPage() {
  const wishlist = useCommerceStore((state) => state.wishlist);
  const products = useAllProducts();
  useSeo({
    title: "Saved — CREW",
    description: "Pieces you saved.",
    path: "/saved",
  });
  const saved = (products.data ?? []).filter((product) =>
    wishlist.includes(product.id),
  );
  return (
    <div className="shop">
      <header className="shop-head">
        <h1>Saved</h1>
      </header>
      {products.isPending && wishlist.length > 0 ? (
        <p role="status">Loading your saved pieces…</p>
      ) : saved.length === 0 ? (
        <div className="state">
          <EmptyHole things={["vinyl", "paris", "disco", "eye", "cd"]} />
          <h2>Nothing saved yet</h2>
          <p>Save a piece from its page to find it here later.</p>
          <Link className="btn btn--light" to="/shop">
            Shop the collection
          </Link>
        </div>
      ) : (
        <ul className="grid">
          {saved.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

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
