import { useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { API_MODE } from "../config/runtime";
import { commerceService } from "../app/services";
import { SacredSigil } from "../components/SacredSigil";
import { SiteSoundToggle } from "../components/SiteSoundToggle";
import { V2MushroomCrew } from "../components/V2MushroomCrew";
import { psychedelicPieces, psychedelicThumb } from "../data/psychedelic";
import { PolicyPage } from "./ContentPages";
import { V2CustomerShell } from "./V2CustomerPages";

/**
 * v2 about / contact / policy pages.
 *
 * About is a scroll-choreographed story built only from copy and data the
 * store already publishes: the existing brand lines, the five real
 * Psychedelic Minds worlds and the existing value pillars. Anything the
 * owner has not supplied yet (origin, people, place, production,
 * sustainability) is a clearly marked placeholder — no facts are invented.
 *
 * Contact keeps the exact v1 submit path (`commerceService.submitContact`,
 * same fields, same validation, same backend contract). What changed is the
 * room around it: the mushroom crew, sacred geometry and a per-topic accent
 * are decoration (`aria-hidden`); the form stays first-class. The delivery
 * wording stays honest: in API mode the server stores the message and its
 * email provider is a local sink that sends nothing, so the page says
 * "stored, not yet emailed" and never implies a live inbox or a reply time.
 */

/* ------------------------------------------------------------------ About */

/** Rotating CSS-3D figure for the about hero: sigil plane, orbit ring, cube. */
function AboutFigure() {
  return (
    <div className="v2-about-figure" aria-hidden="true">
      <span className="v2-about-figure-sigil" data-parallax>
        <SacredSigil variant="iris" />
      </span>
      <span className="v2-about-orbit" />
      <span className="v2-geo-cube">
        {Array.from({ length: 6 }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <span className="v2-about-figure-ring" />
    </div>
  );
}

const ABOUT_PILLARS: readonly (readonly [string, string])[] = [
  ["01 / MAKE ROOM", "Shape a wardrobe around your own pace."],
  ["02 / STAY CURIOUS", "Follow a color, an artwork or a new corner."],
  ["03 / FIND YOUR PEOPLE", "Make style a shared language."],
];

function AboutStory() {
  return (
    <div className="v2-about-story">
      <section className="v2-about-hero" data-chapter="ABOUT" data-reveal>
        <div className="v2-about-hero-copy">
          <p className="v2-eyebrow">CREWWW / ABOUT</p>
          <p className="v2-about-display">
            Make your <em>own frequency.</em>
          </p>
          <p className="v2-about-lede">
            A brand story, shaped around everyday dress, graphic layers and
            finding your people — told in chapters, the way the drops are told.
          </p>
          <div className="v2-about-hero-actions">
            <Link className="v2-btn v2-btn--solid" to="/shop">
              Shop the story <span aria-hidden="true">↗</span>
            </Link>
            <Link className="v2-btn v2-btn--ghost" to="/v2/drops">
              See the drops
            </Link>
          </div>
          <div className="v2-about-sound">
            <span>SOUND / OPTIONAL</span>
            <SiteSoundToggle />
          </div>
        </div>
        <AboutFigure />
      </section>

      <section
        className="v2-about-chapter"
        data-chapter="ORIGIN"
        data-reveal
        aria-labelledby="v2-about-origin"
      >
        <p className="v2-eyebrow">01 / ORIGIN</p>
        <h2 id="v2-about-origin">Clothes for the way you move.</h2>
        <div className="v2-about-copy">
          <p>
            Crewww is a working fashion-world concept: pieces with character,
            useful layers and the confidence to style things your own way.
          </p>
          <p className="v2-about-placeholder">
            <strong>Honest placeholder:</strong> this chapter makes no claims
            about origin, people, place, production or sustainability. Those
            facts are waiting on owner-supplied details before publication.
          </p>
        </div>
      </section>

      <section
        className="v2-about-chapter"
        data-chapter="FIVE WORLDS"
        data-reveal
        aria-labelledby="v2-about-worlds"
      >
        <p className="v2-eyebrow">02 / FIVE WORLDS</p>
        <h2 id="v2-about-worlds">Five worlds. One wardrobe.</h2>
        <p className="v2-about-copy">
          Every Psychedelic Minds piece opens its own world in the room — its
          palette, its glyph, its light. Open one below, or meet them all in the
          drops.
        </p>
        <ul className="v2-about-worlds">
          {psychedelicPieces.map((piece, index) => (
            <li
              key={piece.id}
              style={{ "--accent": piece.accent } as CSSProperties}
            >
              <Link
                to={`/v2/drops/psychedelic-minds?piece=${piece.id}&entered=1`}
                aria-label={`Open the ${piece.name} world in the room`}
              >
                <img
                  src={psychedelicThumb(piece.artwork)}
                  alt=""
                  width={420}
                  height={560}
                  loading="lazy"
                  decoding="async"
                />
                <span className="v2-about-world-glyph" aria-hidden="true">
                  {piece.world.glyph}
                </span>
                <span className="v2-about-world-index">0{index + 1}</span>
                <strong>{piece.name}</strong>
                <em>“{piece.line}”</em>
                <small>
                  {piece.world.name} · {piece.world.realm}
                </small>
                <span className="v2-about-world-open">Open its world ↗</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="v2-about-chapter"
        data-chapter="MAKING"
        data-reveal
        aria-labelledby="v2-about-making"
      >
        <p className="v2-eyebrow">03 / MAKING</p>
        <h2 id="v2-about-making">Made how?</h2>
        <div className="v2-about-copy">
          <p>
            Each piece lists its own materials, fit and care on its product page
            — that listing is the whole claim here.
          </p>
          <p className="v2-about-placeholder">
            <strong>Honest placeholder:</strong> beyond what the product
            listings say, no process or production details are claimed yet. They
            are waiting on owner confirmation.
          </p>
          <p>
            <Link className="v2-text-link" to="/shop">
              Shop the story <span aria-hidden="true">↗</span>
            </Link>
          </p>
        </div>
      </section>

      <section
        className="v2-about-chapter"
        data-chapter="WEARING"
        data-reveal
        aria-labelledby="v2-about-wearing"
      >
        <p className="v2-eyebrow">04 / WEARING</p>
        <h2 id="v2-about-wearing">Worn your way.</h2>
        <div className="v2-about-copy">
          <p>
            Everyday dress, graphic layers, finding your people. Price, sizes
            and availability are shown on the piece itself — in the shop and on
            its product page — so what you see is what you style.
          </p>
          <p>
            <Link className="v2-text-link" to="/v2/drops">
              See the drops <span aria-hidden="true">↗</span>
            </Link>
          </p>
        </div>
      </section>

      <section
        className="v2-about-chapter"
        data-chapter="VALUES"
        data-reveal
        aria-labelledby="v2-about-values"
      >
        <p className="v2-eyebrow">05 / VALUES</p>
        <h2 id="v2-about-values">What the wardrobe stands for.</h2>
        <div className="v2-about-values">
          {ABOUT_PILLARS.map(([label, body]) => (
            <article key={label}>
              <p className="v2-eyebrow">{label}</p>
              <p>{body}</p>
              <span>WORKING BRAND PILLAR / OWNER REVIEW</span>
            </article>
          ))}
        </div>
        <p className="v2-about-cta">
          <Link className="v2-btn v2-btn--solid" to="/shop">
            Shop the edit <span aria-hidden="true">↗</span>
          </Link>
        </p>
      </section>
    </div>
  );
}

/** v2 about page; the living story inside the v2 shell, not v1. */
export function V2AboutPage() {
  return (
    <V2CustomerShell
      title="About us"
      eyebrow="CREWWW v2 / about"
      atmosphere="studio"
      wide
    >
      <AboutStory />
    </V2CustomerShell>
  );
}

/* ---------------------------------------------------------------- Contact */

const TOPIC_ACCENTS: Record<string, string> = {
  general: "#c9ef68",
  product: "#ff4fa3",
  stores: "#49e6ff",
  press: "#b07cff",
};

type ContactStatus = "sent" | "error" | null;

function ContactExperience() {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<ContactStatus>(null);
  const [busy, setBusy] = useState(false);
  const [topic, setTopic] = useState("general");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setBusy(true);
    const data = new FormData(form);
    try {
      await commerceService.submitContact({
        name: String(data.get("name")),
        email: String(data.get("email")),
        topic: String(data.get("topic")),
        message: String(data.get("message")),
      });
      setStatus("sent");
      setMessage(
        API_MODE
          ? "Saved on the server. Email delivery is not connected yet, so your message has not been emailed to a team inbox."
          : "Saved in this browser only. The Crewww team was not contacted.",
      );
      form.reset();
    } catch {
      setStatus("error");
      setMessage("The message could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className={`v2-contact-live${status === "sent" ? " is-sent" : ""}`}
      style={
        {
          "--topic-accent": TOPIC_ACCENTS[topic] ?? TOPIC_ACCENTS.general,
        } as CSSProperties
      }
      aria-labelledby="v2-contact-title"
    >
      <div className="v2-contact-decor" aria-hidden="true">
        <span className="v2-contact-sigil">
          <SacredSigil variant="iris" />
        </span>
        <span className="v2-contact-scanlines" />
        <span className="v2-contact-crew">
          <V2MushroomCrew />
        </span>
        <span className="v2-contact-spores">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>

      <div className="v2-contact-copy">
        <p className="v2-eyebrow">CREWWW / OPEN LINE</p>
        <p className="v2-contact-display" id="v2-contact-title">
          Say <em>hello.</em>
        </p>
        <h2 className="v2-contact-sub">
          We&rsquo;re listening <em>locally.</em>
        </h2>
        <p>
          {API_MODE
            ? "Messages are saved on the server. No email delivery is connected yet — this form stores your message; it does not email a team inbox."
            : "Messages are saved in this browser only and will not reach a team inbox."}
        </p>
        <nav className="v2-contact-routes" aria-label="Helpful pages">
          <Link to="/v2/shipping">Shipping</Link>
          <Link to="/v2/returns">Returns</Link>
          <Link to="/shop">Shop</Link>
        </nav>
      </div>

      <form className="v2-contact-form" onSubmit={submit}>
        <label>
          YOUR NAME
          <input name="name" autoComplete="name" required />
        </label>
        <label>
          EMAIL
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <label>
          WHAT&rsquo;S THIS ABOUT?
          <select
            name="topic"
            defaultValue="general"
            onChange={(event) => setTopic(event.target.value)}
          >
            <option value="general">General enquiry</option>
            <option value="product">Product question</option>
            <option value="stores">Store discovery</option>
            <option value="press">Press / collaboration</option>
          </select>
        </label>
        <label>
          MESSAGE
          <textarea
            name="message"
            minLength={10}
            maxLength={1200}
            rows={5}
            required
          />
        </label>
        <button className="v2-btn v2-btn--solid" type="submit" disabled={busy}>
          {busy ? "SAVING…" : "Send enquiry ↗"}
        </button>
        {message && (
          <p className="v2-contact-status" role="status">
            {message}
          </p>
        )}
        <small>
          {API_MODE
            ? "Stored on the server, not yet emailed."
            : "Local-only · no email delivery."}
        </small>
      </form>
    </section>
  );
}

/** v2 contact page; the same honest form, in a living mushroom room. */
export function V2ContactPage() {
  return (
    <V2CustomerShell
      title="Contact us"
      eyebrow="CREWWW v2 / contact"
      atmosphere="studio"
    >
      <ContactExperience />
    </V2CustomerShell>
  );
}

/** v2 policy page; reused content, v2 shell, not v1. */
export function V2PolicyPage({
  kind,
}: {
  kind: "shipping" | "returns" | "privacy" | "terms";
}) {
  return (
    <V2CustomerShell
      title={kind}
      eyebrow={`CREWWW v2 / ${kind}`}
      atmosphere="studio"
    >
      <PolicyPage kind={kind} />
    </V2CustomerShell>
  );
}
