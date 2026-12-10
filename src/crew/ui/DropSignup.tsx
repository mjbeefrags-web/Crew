import { useId, useState, type FormEvent } from "react";
import { API_MODE } from "../../config/runtime";
import { apiCommerceService } from "../../services/apiCommerceService";

/**
 * "Hear about the next drop first": the one promise the store makes about
 * what comes next, sent to the existing newsletter. It names no date, no
 * restock and no size, because none of those is decided; the owner's email
 * is the only thing it commits to.
 *
 * `quiet` draws Join as an outline button, for pages where Add to cart is
 * already the one yellow action.
 */
export function DropSignup({
  label = "Hear about the next drop first",
  quiet = false,
  className = "",
}: {
  label?: string;
  quiet?: boolean;
  className?: string;
}) {
  const id = useId();
  const inputId = `${id}-email`;
  const errorId = `${id}-error`;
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
      <p className={`ft-done ${className}`.trim()} role="status">
        You’re on the list for the next drop.
      </p>
    );
  return (
    <form
      className={`ft-form ${className}`.trim()}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <label htmlFor={inputId}>{label}</label>
      <div className="ft-row">
        <input
          id={inputId}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Email address"
          aria-invalid={state === "error"}
          aria-describedby={state === "error" ? errorId : undefined}
        />
        <button
          className={`btn ${quiet ? "btn--line" : "btn--light"}`}
          disabled={state === "sending"}
        >
          {state === "sending" ? "Joining…" : "Join"}
        </button>
      </div>
      {state === "error" && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
