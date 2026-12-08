import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import { apiCommerceService } from "../../services/apiCommerceService";

function Newsletter() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
    "idle",
  );
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setState("error");
      setError("Enter a valid email address.");
      return;
    }
    if (!API_MODE) {
      setState("error");
      setError("Sign-up needs the store connection, which is offline here.");
      return;
    }
    setState("sending");
    try {
      await apiCommerceService.submitNewsletter(email);
      setState("done");
      form.reset();
    } catch (cause) {
      setState("error");
      setError(
        cause instanceof Error ? cause.message : "Sign-up failed. Try again.",
      );
    }
  };
  if (state === "done")
    return (
      <p className="ft-done" role="status">
        You’re on the list for the next drop.
      </p>
    );
  return (
    <form
      className="ft-form"
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <label htmlFor="ft-email">Hear about the next drop first</label>
      <div className="ft-row">
        <input
          id="ft-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Email address"
          aria-invalid={state === "error"}
          aria-describedby={state === "error" ? "ft-error" : undefined}
        />
        <button className="btn btn--light" disabled={state === "sending"}>
          {state === "sending" ? "Joining…" : "Join"}
        </button>
      </div>
      {state === "error" && (
        <p id="ft-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function Footer() {
  return (
    <footer className="ft">
      <div className="ft-top">
        <span className="logo-shine">
          <img
            className="ft-mark"
            src="/images/brand/crew-logo-white.webp"
            alt="CREW"
            width={480}
            height={284}
            loading="lazy"
          />
          <span className="logo-glint" aria-hidden="true" />
        </span>
        <Newsletter />
      </div>
      <div className="ft-cols">
        <nav aria-label="Shop">
          <h2>Shop</h2>
          <Link to="/shop">All pieces</Link>
          <Link to="/shop?sort=newest">Newest</Link>
          <Link to="/saved">Saved pieces</Link>
        </nav>
        <nav aria-label="Help">
          <h2>Help</h2>
          <Link to="/delivery">Delivery</Link>
          <Link to="/returns">Returns</Link>
          <Link to="/contact">Contact us</Link>
        </nav>
        <nav aria-label="Account">
          <h2>Account</h2>
          <Link to="/account">Account</Link>
          <Link to="/account/orders">Orders</Link>
          <Link to="/cart">Cart</Link>
        </nav>
        <nav aria-label="Legal">
          <h2>Legal</h2>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
      <p className="ft-base">
        © {new Date().getFullYear()} CREW. Delivery in Egypt, cash on delivery.
      </p>
    </footer>
  );
}
