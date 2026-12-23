import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { API_MODE } from "../../config/runtime";
import { apiAuthService } from "../../services/apiAuthService";
import { useAuthStore } from "../../state/authStore";
import { isNew, markSeen, readAlerts, readSeen } from "./alerts";
import {
  useCan,
  useMessages,
  useOpenOrders,
  useOrderWindow,
  useStock,
  useUnread,
} from "./data";
import { ago } from "./format";
import { Icon } from "./icons";
import { AllClear, Layer, Loading, Toasts } from "./kit";
import { GROUPS, opens, placeAt, type Place } from "./nav";
import { OrderDrawer } from "./OrderDrawer";
import { Search } from "./Search";
import { roleName } from "./people";
import { useConsoleStore } from "./store";

function useAlerts() {
  const range = useConsoleStore((state) => state.range);
  const open = useOpenOrders();
  const recent = useOrderWindow(range);
  const messages = useMessages();
  const { stock } = useStock();
  return useMemo(
    () =>
      readAlerts({
        open: open.data?.items,
        delivered: recent.data?.orders,
        messages: messages.data?.items,
        stock,
      }),
    [open.data, recent.data, messages.data, stock],
  );
}

function PlaceLink({
  place,
  count,
  short,
}: {
  place: Place;
  count?: number;
  short?: boolean;
}) {
  return (
    <NavLink
      to={place.to}
      end={place.to === "/admin"}
      className="oc-place"
      title={place.name}
    >
      <Icon name={place.icon} />
      <span>{(short && place.short) || place.name}</span>
      {count ? (
        <b>
          {count}
          <span className="visually-hidden"> waiting</span>
        </b>
      ) : null}
    </NavLink>
  );
}

function Source() {
  return API_MODE ? (
    <span className="oc-source">Live store</span>
  ) : (
    <span className="oc-source is-demo">Demo, sample data</span>
  );
}

/** /admin/* frame: places on the left, search and alerts on top. */
export function Shell() {
  const can = useCan();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetching = useIsFetching({ queryKey: ["admin"] }) > 0;
  const user = useAuthStore((state) => state.user);
  const { folded, toggleFolded, searching, setSearching } = useConsoleStore();
  const [layer, setLayer] = useState<"alerts" | "profile" | "more" | null>(
    null,
  );
  const [seen, setSeen] = useState(readSeen);
  const [params, setParams] = useSearchParams();
  const main = useRef<HTMLElement>(null);
  const alerts = useAlerts();
  const unread = useUnread();
  const fresh = alerts.filter((alert) => isNew(alert, seen)).length;
  const waiting = useOpenOrders().data?.items.filter((order) =>
    ["pending_payment", "confirmed"].includes(order.status),
  ).length;
  const here = placeAt(location.pathname);
  const orderId = params.get("order");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey))
        return;
      // Another layer is open: leave it be rather than stacking on it.
      if (document.querySelector(".oc-layer")) return;
      event.preventDefault();
      setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSearching]);

  // A new page starts at its top, with whatever was open put away.
  useEffect(() => {
    window.scrollTo(0, 0);
    setLayer(null);
  }, [location.pathname]);

  const closeOrder = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("order");
        return next;
      },
      { replace: true },
    );
  const openAlerts = () => setLayer("alerts");
  const closeLayer = () => {
    if (layer === "alerts") setSeen(markSeen());
    setLayer(null);
  };
  const logOut = async () => {
    await apiAuthService.logout().catch(() => undefined);
    queryClient.removeQueries({ queryKey: ["admin"] });
    navigate("/login", { replace: true });
  };

  const groups = GROUPS.map((group) => ({
    ...group,
    places: group.places.filter((place) => opens(place, can)),
  })).filter((group) => group.places.length);
  const places = groups.flatMap((group) => group.places);
  const countFor = (place: Place) =>
    place.to === "/admin/orders" ? waiting : undefined;
  // Four places fit beside "More" under a thumb.
  const thumb = places.slice(0, 4);
  const name = user?.first_name || (API_MODE ? "Your account" : "Demo owner");

  return (
    <div className={folded ? "oc is-folded" : "oc"}>
      <a
        className="skip"
        href="#oc-main"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to the page
      </a>
      <aside className="oc-side">
        <Link to="/admin" className="oc-brand" aria-label="CREW owner console">
          <span className="logo-mark" aria-hidden="true" />
          <span>Owner console</span>
        </Link>
        <nav aria-label="Console">
          {groups.map((group, index) => (
            <div key={group.name ?? index} className="oc-places">
              {group.name && <p>{group.name}</p>}
              {group.places.map((place) => (
                <PlaceLink
                  key={place.to}
                  place={place}
                  count={countFor(place)}
                />
              ))}
            </div>
          ))}
        </nav>
        <div className="oc-side-foot">
          <Link to="/" className="oc-place" title="Back to the shop">
            <Icon name="out" />
            <span>Back to the shop</span>
          </Link>
          <button
            type="button"
            className="oc-place"
            aria-pressed={folded}
            title={folded ? "Widen the sidebar" : "Fold the sidebar"}
            onClick={toggleFolded}
          >
            <Icon name="fold" />
            <span>Fold the sidebar</span>
          </button>
        </div>
      </aside>

      <div className="oc-stage">
        <header className="oc-bar">
          <Link
            to="/admin"
            className="oc-bar-mark"
            aria-label="CREW owner console"
          >
            <span className="logo-mark" aria-hidden="true" />
          </Link>
          <nav className="oc-crumbs" aria-label="You are here">
            {here && here.to !== "/admin" ? (
              <>
                <Link to="/admin">Command center</Link>
                <Icon name="next" />
                <span aria-current="page">{here.name}</span>
              </>
            ) : (
              <span aria-current="page">Command center</span>
            )}
          </nav>
          <button
            type="button"
            className="oc-find"
            aria-label="Search the console"
            onClick={() => setSearching(true)}
          >
            <Icon name="search" />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </button>
          <Source />
          <button
            type="button"
            className={fetching ? "oc-round is-busy" : "oc-round"}
            aria-label={fetching ? "Refreshing" : "Refresh the numbers"}
            onClick={() =>
              void queryClient.invalidateQueries({ queryKey: ["admin"] })
            }
          >
            <Icon name="refresh" />
          </button>
          <button
            type="button"
            className="oc-round"
            aria-label={fresh ? `Alerts, ${fresh} new` : "Alerts"}
            onClick={openAlerts}
          >
            <Icon name="bell" />
            {fresh > 0 && <b aria-hidden="true">{fresh}</b>}
          </button>
          <button
            type="button"
            className="oc-round"
            aria-label="Your account"
            onClick={() => setLayer("profile")}
          >
            <Icon name="person" />
          </button>
        </header>

        <main id="oc-main" ref={main} tabIndex={-1}>
          {unread.stale && (
            <p className="oc-notice" role="status">
              The last refresh didn’t finish, so some figures may be out of
              date.
            </p>
          )}
          <Suspense fallback={<Loading rows={6} label="Opening the page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className="oc-thumb" aria-label="Main places">
        {thumb.map((place) => (
          <PlaceLink
            key={place.to}
            place={place}
            count={countFor(place)}
            short
          />
        ))}
        <button
          type="button"
          className="oc-place"
          aria-haspopup="dialog"
          onClick={() => setLayer("more")}
        >
          <Icon name="menu" />
          <span>More</span>
        </button>
      </nav>

      {layer === "alerts" && (
        <Layer label="Alerts" kind="menu" onClose={closeLayer}>
          <header className="oc-sheet-head">
            <div>
              <h2>Alerts</h2>
              <p>Read from orders, messages and stock right now.</p>
            </div>
            <button
              type="button"
              className="oc-round"
              aria-label="Close alerts"
              onClick={closeLayer}
            >
              <Icon name="close" />
            </button>
          </header>
          {alerts.length > 0 && (
            <ul className="oc-alerts">
              {alerts.map((alert) => (
                <li key={alert.key}>
                  <Link to={alert.to} onClick={closeLayer}>
                    <Icon name={alert.icon} />
                    <span>
                      <strong>
                        {alert.title}
                        {isNew(alert, seen) && <em>New</em>}
                      </strong>
                      <small>
                        {alert.detail}
                        {alert.at && `. ${ago(alert.at)}`}
                      </small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(!alerts.length || unread.missing) && (
            <AllClear {...unread}>Nothing needs you.</AllClear>
          )}
        </Layer>
      )}

      {layer === "profile" && (
        <Layer label="Your account" kind="menu" onClose={closeLayer}>
          <header className="oc-sheet-head">
            <div>
              <h2>{name}</h2>
              <p>
                {user
                  ? `${user.email}, ${roleName(user.role).toLowerCase()}`
                  : "Nobody is logged in. The demo runs on sample data."}
              </p>
            </div>
            <button
              type="button"
              className="oc-round"
              aria-label="Close"
              onClick={closeLayer}
            >
              <Icon name="close" />
            </button>
          </header>
          <div className="oc-menu">
            <Link to="/">
              <Icon name="out" />
              Back to the shop
            </Link>
            {user && (
              <button type="button" onClick={() => void logOut()}>
                <Icon name="close" />
                Log out
              </button>
            )}
          </div>
        </Layer>
      )}

      {layer === "more" && (
        <Layer label="All places" kind="menu" onClose={closeLayer}>
          <header className="oc-sheet-head">
            <h2>All places</h2>
            <button
              type="button"
              className="oc-round"
              aria-label="Close"
              onClick={closeLayer}
            >
              <Icon name="close" />
            </button>
          </header>
          <nav className="oc-menu" aria-label="All places">
            {places.map((place) => (
              <Link
                key={place.to}
                to={place.to}
                aria-current={here === place ? "page" : undefined}
                onClick={closeLayer}
              >
                <Icon name={place.icon} />
                {place.name}
              </Link>
            ))}
            <Link to="/">
              <Icon name="out" />
              Back to the shop
            </Link>
          </nav>
        </Layer>
      )}

      {searching && <Search onClose={() => setSearching(false)} />}
      {orderId && can("orders.view") && (
        <OrderDrawer key={orderId} id={orderId} onClose={closeOrder} />
      )}
      <Toasts />
    </div>
  );
}
