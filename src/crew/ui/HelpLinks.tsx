import { Link, useLocation } from "react-router-dom";

const HELP = [
  ["/find-order", "Find my order"],
  ["/delivery", "Delivery"],
  ["/returns", "Returns and exchanges"],
  ["/contact", "Contact us"],
] as const;

/** The other help pages, beside each one: the answer may be next door. */
export function HelpLinks() {
  const { pathname } = useLocation();
  return (
    <nav className="help-links" aria-labelledby="help-links-title">
      <h2 id="help-links-title">More help</h2>
      <ul>
        {HELP.filter(([to]) => to !== pathname).map(([to, label]) => (
          <li key={to}>
            <Link to={to}>{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
