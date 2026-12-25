import { Link, useLocation, useNavigate } from "react-router-dom";
import { nextStop } from "../data/places";
import { plunge } from "../horizon/plunge";
import { HoleMark } from "../ui/HoleMark";

/** At the end of a page people browse, the hole has the next one ready
 *  (data/places.ts): fall in, and come out there. */
export function NextStop() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const next = nextStop(pathname);
  if (!next) return null;
  return (
    <Link
      className="next-stop"
      to={next.to}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        const box = event.currentTarget
          .querySelector(".hole-mark")!
          .getBoundingClientRect();
        plunge(
          null,
          { x: box.left + box.width / 2, y: box.top + box.height / 2 },
          () => navigate(next.to),
        );
      }}
    >
      <HoleMark />
      <span className="next-stop-words">
        <span>Next stop</span>
        <strong>{next.name}</strong>
        <span>{next.note}</span>
      </span>
    </Link>
  );
}
