import { Link } from "react-router-dom";

/**
 * Where the shopper is in buying: Cart, Details, Placed. Earlier steps link
 * back while the order is still open; once it is placed there is no going
 * back to a cart that has been emptied, so nothing links.
 */
const STEPS = [
  { key: "cart", label: "Cart", to: "/cart" },
  { key: "details", label: "Details", to: "/checkout" },
  { key: "placed", label: "Placed", to: undefined },
] as const;

export type Step = (typeof STEPS)[number]["key"];

export function Steps({ current }: { current: Step }) {
  const at = STEPS.findIndex((step) => step.key === current);
  return (
    <nav className="steps" aria-label="Checkout progress">
      <ol>
        {STEPS.map((step, index) => {
          const state = index < at ? "done" : index === at ? "current" : "next";
          const linkable = state === "done" && current !== "placed" && step.to;
          const body = (
            <>
              <span className="steps-mark" aria-hidden="true">
                {state === "done" ? "✓" : index + 1}
              </span>
              <span className="steps-label">{step.label}</span>
              {state === "done" && (
                <span className="visually-hidden">, done</span>
              )}
            </>
          );
          return (
            <li
              key={step.key}
              data-state={state}
              aria-current={state === "current" ? "step" : undefined}
            >
              {linkable ? (
                <Link to={step.to}>{body}</Link>
              ) : (
                <span>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
