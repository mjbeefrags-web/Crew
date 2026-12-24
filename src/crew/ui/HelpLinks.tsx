import { Link, useLocation } from "react-router-dom";
import { PageThing } from "./PageThing";

const HELP = [
  ["/find-order", "Find my order"],
  ["/delivery", "Delivery"],
  ["/returns", "Returns and exchanges"],
  ["/contact", "Contact us"],
] as const;

/** Each page's own companion: a parcel on its way, a record that comes back
 *  round, a keyhole, a stack of small print, an eye out for your order. */
const COMPANION: Record<string, string> = {
  "/delivery": "planet",
  "/returns": "vinyl",
  "/privacy": "keyhole",
  "/terms": "books",
  "/find-order": "eye",
};

/** The other help pages, beside each one: the answer may be next door. */
export function HelpLinks() {
  const { pathname } = useLocation();
  return (
    <nav className="help-links" aria-labelledby="help-links-title">
      <PageThing name={COMPANION[pathname] ?? "bubble"} />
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
