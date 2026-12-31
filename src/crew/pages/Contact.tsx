import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { commerceService } from "../../app/services";
import { API_MODE } from "../../config/runtime";
import { useSeo } from "../../lib/useSeo";
import { Horizon } from "../horizon/Horizon";
import { SPACE_ONLY } from "../horizon/texture";
import { FACTS } from "../lib/facts";
import { pullFrames } from "../lib/pullIn";
import { ShopSky } from "../ui/ShopSky";
import "../styles/contact.css";

/**
 * Contact: the form is the first thing on the page, and the answers most
 * people come for are beside it. A message that has been sent goes into the
 * black hole, the way everything on the site that leaves you does.
 */

/** The form falls into the hole once the message is safely away. */
async function fallIn(form: HTMLElement, hole: HTMLElement | null) {
  if (
    !hole ||
    typeof form.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const from = form.getBoundingClientRect();
  const to = hole.getBoundingClientRect();
  const toHole = {
    x: to.left + to.width / 2 - (from.left + from.width / 2),
    y: to.top + to.height / 2 - (from.top + from.height / 2),
  };
  try {
    await form.animate(pullFrames(toHole, "in"), {
      duration: 900,
      fill: "forwards",
    }).finished;
  } catch {
    // Left the page while it fell: nothing more to show.
  }
}

/** Where the hole is on the first screen; .ct-hole (contact.css) matches. */
const PLACE = {
  wide: [0.24, 0.74],
  narrow: [0.86, 0.09],
  size: 0.52,
} as const;

/** Sent as the API's free-text topic (2 to 80 characters). */
const TOPICS = [
  { value: "order", label: "An order" },
  { value: "sizing", label: "Sizing" },
  { value: "returns", label: "Returns or exchanges" },
  { value: "collaboration", label: "Collaborations" },
  { value: "general", label: "Something else" },
] as const;
type Topic = (typeof TOPICS)[number]["value"];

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
  const hole = useRef<HTMLDivElement | null>(null);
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
      await fallIn(form, hole.current);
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
      <div className="ct">
        <div className="ct-space" aria-hidden="true">
          <Horizon backdrop={SPACE_ONLY} ate placement={PLACE} />
          {/* Where the hole is, so a sent message knows where to fall. */}
          <div ref={hole} className="ct-hole" />
        </div>
        <div className="ct-top">
          <header className="ct-head">
            <h1>Contact us</h1>
            <p>
              An order, a size, an idea. Write to us and we’ll answer by email.
            </p>
            <ul className="ct-links">
              <li>
                <Link to="/find-order">Find my order</Link>
              </li>
              <li>
                <Link to="/delivery">Delivery charges</Link>
              </li>
              <li>
                <Link to="/returns">Returns and exchanges</Link>
              </li>
              {FACTS.contact.email && (
                <li>
                  <a href={`mailto:${FACTS.contact.email}`}>
                    {FACTS.contact.email}
                  </a>
                </li>
              )}
              {FACTS.contact.phone && (
                <li>
                  <a href={`tel:${FACTS.contact.phone.replace(/\s/g, "")}`}>
                    {FACTS.contact.phone}
                  </a>
                </li>
              )}
            </ul>
          </header>

          {status === "sent" ? (
            <div className="ct-panel ct-done" role="status">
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
                className="btn btn--line"
                onClick={() => setStatus("idle")}
              >
                Send another message
              </button>
            </div>
          ) : (
            <form
              className="ct-panel ct-form"
              onSubmit={(event) => void submit(event)}
              noValidate
              aria-busy={status === "sending"}
            >
              <fieldset className="ct-topics">
                <legend>What’s it about?</legend>
                <div className="ct-topic-options">
                  {TOPICS.map((item) => (
                    <label key={item.value} className="ct-topic">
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
                <span className="ct-field-head">
                  <label htmlFor="c-message">Message</label>
                  <span className="ct-count" aria-hidden="true">
                    {length.toLocaleString("en")} /{" "}
                    {MESSAGE_MAX.toLocaleString("en")}
                  </span>
                </span>
                <textarea
                  {...fieldProps("message")}
                  rows={6}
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
                  Your message didn’t send. Nothing you wrote was lost: check
                  your connection and send it again.
                </p>
              )}
              <button
                className="btn btn--light contact-send"
                type="submit"
                disabled={status === "sending"}
              >
                {status === "sending" ? "Sending…" : "Send message"}
              </button>
            </form>
          )}
        </div>

        <section className="ct-faq" aria-labelledby="ct-faq">
          <h2 id="ct-faq">Quick answers</h2>
          <div>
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
      const form = document.querySelector<HTMLFormElement>(".ct-form");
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
