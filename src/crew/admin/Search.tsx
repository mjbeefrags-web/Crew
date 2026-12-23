import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useCan,
  useCustomers,
  useOpenOrders,
  useOrderWindow,
  useProducts,
} from "./data";
import { Icon } from "./icons";
import { Layer } from "./kit";
import { findInConsole } from "./find";
import { useConsoleStore } from "./store";

/** Ctrl or ⌘ K: go to a page, a piece, a person or an order. */
export function Search({ onClose }: { onClose: () => void }) {
  const can = useCan();
  const navigate = useNavigate();
  const range = useConsoleStore((state) => state.range);
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const products = useProducts();
  const customers = useCustomers();
  const open = useOpenOrders();
  const recent = useOrderWindow(range);

  const orders = useMemo(() => {
    const byId = new Map(
      [...(open.data?.items ?? []), ...(recent.data?.orders ?? [])].map(
        (order) => [order.id, order],
      ),
    );
    return [...byId.values()];
  }, [open.data, recent.data]);
  const hits = useMemo(
    () =>
      findInConsole(typed, {
        can,
        products: products.data,
        customers: customers.data?.items,
        orders,
      }),
    [typed, can, products.data, customers.data, orders],
  );
  const active = Math.min(at, Math.max(0, hits.length - 1));

  const go = (index: number) => {
    const hit = hits[index];
    if (!hit) return;
    onClose();
    navigate(hit.to);
  };

  return (
    <Layer label="Search the console" kind="search" onClose={onClose}>
      <div className="oc-search-box">
        <Icon name="search" />
        <input
          type="text"
          role="combobox"
          aria-label="Search pages, pieces, customers and orders"
          aria-expanded="true"
          aria-controls="oc-search-hits"
          aria-activedescendant={hits.length ? `oc-hit-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Page, piece, customer, email or order"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setAt(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              const next = (active + step + hits.length) % (hits.length || 1);
              setAt(next);
              document
                .getElementById(`oc-hit-${next}`)
                ?.scrollIntoView({ block: "nearest" });
            } else if (event.key === "Enter") {
              event.preventDefault();
              go(active);
            }
          }}
        />
        <button
          type="button"
          className="oc-round"
          aria-label="Close search"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <ul
        id="oc-search-hits"
        className="oc-hits"
        role="listbox"
        aria-label="Results"
      >
        {hits.map((hit, index) => (
          <li
            key={hit.key}
            id={`oc-hit-${index}`}
            role="option"
            aria-selected={index === active}
            onPointerMove={() => setAt(index)}
            onClick={() => go(index)}
          >
            <Icon name={hit.icon} />
            <span>
              {hit.name}
              <small>{hit.detail}</small>
            </span>
          </li>
        ))}
      </ul>
      {!hits.length && (
        <p className="oc-quiet oc-hits-none" role="status">
          Nothing matches “{typed.trim()}”. Try an email, a phone number or a
          piece’s name.
        </p>
      )}
    </Layer>
  );
}
