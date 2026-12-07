import { useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { API_MODE } from "../config/runtime";
import { commerceService } from "../app/services";
import { SacredSigil } from "../components/SacredSigil";
import { SacredRing } from "../components/SacredRing";
import { BlackHoleCanvas } from "../components/BlackHoleCanvas";
import { V2MushroomCrew } from "../components/V2MushroomCrew";
import { V2SolarSystem } from "../components/V2SolarSystem";
import { EventHorizonSlideshow } from "./V2ShopPages";
import { SiteSoundToggle } from "../components/SiteSoundToggle";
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
    <div className="v2-about-figure" aria-hidden="true" data-motion-scope>
      <span className="v2-about-ring4d">
        <SacredRing />
      </span>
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

/**
 * The iris transition, live: press the button and the pupil opens over a
 * colour field. The same wipe the room uses, caught in a card.
 */
function IrisDemo() {
  const [open, setOpen] = useState(false);
  return (
    <figure className="v2-about-card">
      <div className="v2-about-irisbox" aria-hidden="true">
        <span className={`v2-about-iris${open ? " is-open" : ""}`} />
      </div>
      <figcaption>
        <span>TRANSITIONS</span>
        <strong>The iris that opens every door.</strong>
        <button
          type="button"
          className="v2-about-iris-btn"
          aria-pressed={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Close the iris" : "Play the iris"}
        </button>
      </figcaption>
    </figure>
  );
}

function AboutStory() {
  return (
    <div className="v2-about-story">
      <section className="v2-about-hero" data-chapter="ABOUT" data-reveal>
        <span
          className="v2-about-sparkle"
          style={{ top: "10%", left: "4%" }}
          aria-hidden="true"
        >
          ✦
        </span>
        <span
          className="v2-about-sparkle"
          style={{ top: "22%", left: "38%", animationDelay: "-1.1s" }}
          aria-hidden="true"
        >
          ✦
        </span>
        <span
          className="v2-about-sparkle"
          style={{ top: "8%", right: "10%", animationDelay: "-2s" }}
          aria-hidden="true"
        >
          ✧
        </span>
        <span
          className="v2-about-sparkle"
          style={{ bottom: "18%", left: "44%", animationDelay: "-2.7s" }}
          aria-hidden="true"
        >
          ✦
        </span>
        <span
          className="v2-about-sparkle"
          style={{ bottom: "10%", right: "22%", animationDelay: "-0.6s" }}
          aria-hidden="true"
        >
          ✧
        </span>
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
        data-chapter="FIVE WORLDS"
        data-reveal
        aria-labelledby="v2-about-worlds"
      >
        <p className="v2-eyebrow">01 / FIVE WORLDS</p>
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
        data-chapter="LIVING SYSTEMS"
        data-reveal
        aria-labelledby="v2-about-living"
      >
        <p className="v2-eyebrow">02 / LIVING SYSTEMS</p>
        <h2 id="v2-about-living">
          The best of the site, <em>alive.</em>
        </h2>
        <p className="v2-about-copy">
          This is what we&rsquo;re made of: real simulations, sacred math,
          living type and a crew that never sits still. Every card below is
          running live — not a screenshot.
        </p>
        <div className="v2-about-showcase">
          <figure className="v2-about-card">
            <div className="v2-about-hole" aria-hidden="true">
              <BlackHoleCanvas />
            </div>
            <figcaption>
              <span>EVENT HORIZON — LIVE</span>
              <strong>One gravity. Five plates.</strong>
            </figcaption>
          </figure>
          <figure className="v2-about-card">
            <div className="v2-about-crew" aria-hidden="true">
              <V2MushroomCrew />
            </div>
            <figcaption>
              <span>THE CREW</span>
              <strong>Passing it back and forth.</strong>
            </figcaption>
          </figure>
          <figure className="v2-about-card">
            <div className="v2-about-ringcard" aria-hidden="true">
              <span className="v2-about-ringbig">
                <SacredRing />
              </span>
            </div>
            <figcaption>
              <span>4D GEOMETRY</span>
              <strong>Turning in orbit, in four dimensions.</strong>
            </figcaption>
          </figure>
          <figure className="v2-about-card">
            <div className="v2-about-planets" aria-hidden="true">
              <V2SolarSystem variant="home" />
            </div>
            <figcaption>
              <span>PLANET SYSTEMS</span>
              <strong>Eight worlds, Kepler-paced, moons included.</strong>
            </figcaption>
          </figure>
          <IrisDemo />
          <figure className="v2-about-card">
            <div className="v2-about-type" aria-hidden="true">
              <span className="aa">Aa</span>
              <span className="retro">your own frequency</span>
              <span className="body">
                Nutmeg reads quiet. Headline shouts. Retroovy sings — sparingly.
              </span>
            </div>
            <figcaption>
              <span>TYPE SYSTEM</span>
              <strong>Headline, body and script, set live.</strong>
            </figcaption>
          </figure>
        </div>
        <EventHorizonSlideshow />
        <p className="v2-about-copy v2-about-showcase-note">
          Worlds from the design pack — the same skies the room drifts through.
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
      data-reveal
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
