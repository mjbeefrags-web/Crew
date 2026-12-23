import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import type { UseQueryResult } from "@tanstack/react-query";
import type { MetricRange } from "../../domain/admin";
import { useDialogFocus } from "../../lib/useDialogFocus";
import { editorialFor, modelSetFor, photoAt } from "../data/editorial";
import { count, problemText } from "./format";
import { Icon, type IconName } from "./icons";
import { paymentName, statusName } from "./orders";
import { useConsoleStore } from "./store";

/* ─── Page furniture ───────────────────────────────────────────────────── */

const RANGES: MetricRange[] = [7, 30, 90];

export function PageHead({
  title,
  note,
  range = false,
  children,
}: {
  title: string;
  note?: ReactNode;
  /** Show the period switch, for pages whose figures follow it. */
  range?: boolean;
  children?: ReactNode;
}) {
  const chosen = useConsoleStore((state) => state.range);
  const setRange = useConsoleStore((state) => state.setRange);
  useEffect(() => {
    document.title = `${title} | CREW owner console`;
  }, [title]);
  return (
    <header className="oc-head">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {(range || children) && (
        <div className="oc-head-side">
          {range && (
            <Choice
              label="Period"
              options={RANGES.map((days) => ({
                value: String(days),
                name: `${days} days`,
              }))}
              value={String(chosen)}
              onChange={(value) => setRange(Number(value) as MetricRange)}
            />
          )}
          {children}
        </div>
      )}
    </header>
  );
}

/** A short set of options, one of them on. */
export function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; name: string; count?: number }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="oc-choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.name}
          {option.count !== undefined && <b>{count(option.count)}</b>}
        </button>
      ))}
    </div>
  );
}

export function Panel({
  title,
  note,
  action,
  className = "",
  children,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`oc-panel ${className}`} aria-labelledby={id}>
      <header className="oc-panel-head">
        <div>
          <h2 id={id}>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Figures({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <dl className="oc-figures" aria-label={label}>
      {children}
    </dl>
  );
}

export function Figure({
  label,
  value,
  note,
  change,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  /** The move against the period before, already worded. */
  change?: string;
}) {
  return (
    <div className="oc-figure">
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {(change || note) && (
          <span>
            {change && <b>{change}</b>} {note}
          </span>
        )}
      </dd>
    </div>
  );
}

/* ─── Waiting, empty and failed ────────────────────────────────────────── */

export function Loading({
  rows = 4,
  label = "Loading",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className="oc-loading" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <i key={index} aria-hidden="true" />
      ))}
    </div>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="oc-empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Failed({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="oc-empty oc-failed" role="alert">
      <strong>This didn’t load</strong>
      <p>{problemText(error)}</p>
      {retry && (
        <button type="button" className="oc-btn" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** What an empty list says: never "all clear" while something is unread. */
export function AllClear({
  waiting,
  missing,
  children,
}: {
  waiting: boolean;
  missing: boolean;
  children: ReactNode;
}) {
  return missing ? (
    <p className="oc-problem">
      Some of the store’s figures didn’t load, so this list may be incomplete.
    </p>
  ) : (
    <p className="oc-quiet">{waiting ? "Reading the store…" : children}</p>
  );
}

/** One query's place on the page: its shape, its failure, or its data. */
export function Block<T>({
  query,
  rows,
  children,
}: {
  query: UseQueryResult<T>;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError)
    return <Failed error={query.error} retry={() => void query.refetch()} />;
  return <Loading rows={rows} />;
}

/* ─── Marks ────────────────────────────────────────────────────────────── */

/**
 * The console's signature: an order's progress as a phase of the moon, from
 * new (placed) to full (delivered). Shape carries it, not colour, and the
 * name always sits beside it.
 */
const PHASE: Record<string, string> = {
  pending_payment: "M10 2.6a7.4 7.4 0 0 1 0 14.8 11 11 0 0 0 0-14.8Z",
  confirmed: "M10 2.6a7.4 7.4 0 0 1 0 14.8 11 11 0 0 0 0-14.8Z",
  processing: "M10 2.6a7.4 7.4 0 0 1 0 14.8Z",
  shipped: "M10 2.6a7.4 7.4 0 0 1 0 14.8 11 11 0 0 1 0-14.8Z",
  delivered: "M10 2.6a7.4 7.4 0 0 1 0 14.8 7.4 7.4 0 0 1 0-14.8Z",
};

export function Moon({ status }: { status: string }) {
  return (
    <svg className="oc-moon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7.4" />
      {PHASE[status] ? (
        <path d={PHASE[status]} />
      ) : (
        <line x1="4.8" y1="15.2" x2="15.2" y2="4.8" />
      )}
    </svg>
  );
}

export function Status({ status }: { status: string }) {
  return (
    <span className="oc-status" data-status={status}>
      <Moon status={status} />
      {statusName(status)}
    </span>
  );
}

export function Payment({ status }: { status: string }) {
  return (
    <span className="oc-pay" data-pay={status}>
      {paymentName(status)}
    </span>
  );
}

export function Tag({
  tone = "plain",
  children,
}: {
  tone?: "plain" | "bad" | "on";
  children: ReactNode;
}) {
  return <span className={`oc-tag is-${tone}`}>{children}</span>;
}

/** The piece's print, or its photo when it has none. */
export function PiecePhoto({ slug, src }: { slug?: string; src?: string }) {
  const image = editorialFor(slug)?.artwork ?? src;
  return image ? (
    <img className="oc-piece" src={image} alt="" loading="lazy" />
  ) : (
    <span className="oc-piece is-blank" aria-hidden="true" />
  );
}

/** The photo shoppers see first: the site's own set, or the stored one. */
export const shopPhoto = (slug: string, stored: string) =>
  photoAt(modelSetFor(slug)?.back ?? stored, 480);

/* ─── Tables that become cards on a phone ──────────────────────────────── */

export type Column<T> = {
  head: string;
  cell: (row: T) => ReactNode;
  /** Numbers sit on the right and line up. */
  number?: boolean;
  /**
   * On a phone each row is a card. "title" and a number at the "end" share
   * the first line, "start" and "end" the next, "line" stands alone without
   * its heading, and "hide" drops out. Anything else keeps its heading.
   */
  phone?: "title" | "start" | "end" | "line" | "hide";
  /** Left out of the table, not the card, where the table has little room. */
  wide?: boolean;
};

export function Table<T>({
  label,
  columns,
  rows,
  rowKey,
  empty,
  selected,
}: {
  label: string;
  columns: Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  selected?: string | null;
}) {
  if (!rows.length) return <>{empty}</>;
  return (
    <table className="oc-table">
      <caption className="visually-hidden">{label}</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.head}
              scope="col"
              className={
                [column.number && "is-number", column.wide && "is-wide"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            >
              {column.head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={rowKey(row)}
            className={selected === rowKey(row) ? "is-open" : undefined}
          >
            {columns.map((column) => (
              <td
                key={column.head}
                data-head={column.head}
                className={
                  [
                    column.number && "is-number",
                    column.wide && "is-wide",
                    column.phone && `phone-${column.phone}`,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
              >
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  busy,
  noun,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  busy?: boolean;
  noun: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages < 2) return null;
  return (
    <nav className="oc-pager" aria-label={`Pages of ${noun}s`}>
      <span>
        Page {page} of {pages}, {count(total)} in all
      </span>
      <button
        type="button"
        className="oc-btn"
        disabled={page <= 1 || busy}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="oc-btn"
        disabled={page >= pages || busy}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

/* ─── Forms ────────────────────────────────────────────────────────────── */

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="oc-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="oc-switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i aria-hidden="true" />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/**
 * A step that can't be undone asks once more, in place, and says what will
 * happen. Focus moves to the question, and back if the answer is no.
 */
export function Confirm({
  ask,
  title,
  children,
  confirm,
  busy,
  onConfirm,
}: {
  /** The button that starts it. */
  ask: string;
  title: string;
  children: ReactNode;
  confirm: string;
  busy?: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) keepRef.current?.focus();
    else if (wasOpen.current) askRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  if (!open)
    return (
      <button
        ref={askRef}
        type="button"
        className="oc-btn oc-btn--bad"
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        {ask}
      </button>
    );
  return (
    <div className="oc-confirm" role="group" aria-label={title}>
      <strong>{title}</strong>
      <p>{children}</p>
      <div>
        <button
          ref={keepRef}
          type="button"
          className="oc-btn"
          onClick={() => setOpen(false)}
        >
          Keep it
        </button>
        <button
          type="button"
          className="oc-btn oc-btn--bad is-solid"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            onConfirm();
          }}
        >
          {confirm}
        </button>
      </div>
    </div>
  );
}

/* ─── Layers ───────────────────────────────────────────────────────────── */

/** A side drawer, a small dialog, or the search box. Same rules for each:
 *  focus stays inside, Escape and the shade close it, focus goes back. */
export function Layer({
  label,
  kind,
  onClose,
  children,
}: {
  label: string;
  kind: "drawer" | "dialog" | "search" | "menu";
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(true, onClose, ref);
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  return createPortal(
    <div className={`oc-layer is-${kind}`} ref={ref}>
      <div className="oc-shade" aria-hidden="true" onClick={onClose} />
      <div
        className="oc-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        {children}
      </div>
    </div>,
    document.getElementById("root") ?? document.body,
  );
}

export function Drawer({
  title,
  note,
  kind = "drawer",
  onClose,
  footer,
  children,
}: {
  title: string;
  note?: ReactNode;
  kind?: "drawer" | "dialog";
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Layer label={title} kind={kind} onClose={onClose}>
      <header className="oc-sheet-head">
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        <button
          type="button"
          className="oc-round"
          aria-label="Close"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="oc-sheet-body">{children}</div>
      {footer && <footer className="oc-sheet-foot">{footer}</footer>}
    </Layer>
  );
}

const TOAST_MS = { done: 5000, failed: 9000 };

/** Notices after a change. They leave on their own and can be closed. */
export function Toasts() {
  const toasts = useConsoleStore((state) => state.toasts);
  const dismiss = useConsoleStore((state) => state.dismiss);
  useEffect(() => {
    const newest = toasts.at(-1);
    if (!newest) return undefined;
    const timer = window.setTimeout(
      () => dismiss(newest.id),
      TOAST_MS[newest.tone],
    );
    return () => window.clearTimeout(timer);
  }, [toasts, dismiss]);
  return createPortal(
    <div className="oc-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <p key={toast.id} className={`oc-toast is-${toast.tone}`}>
          <Icon name={toast.tone === "done" ? "done" : "alert"} />
          <span>{toast.text}</span>
          <button
            type="button"
            aria-label="Close this notice"
            onClick={() => dismiss(toast.id)}
          >
            <Icon name="close" />
          </button>
        </p>
      ))}
    </div>,
    document.body,
  );
}

/* ─── Small lists ──────────────────────────────────────────────────────── */

/** A ranked list: name, figure, and a bar for its share of the largest. */
export function Ranked({
  rows,
  empty,
}: {
  rows: {
    key: string;
    name: string;
    value: number;
    text: string;
    photo?: ReactNode;
  }[];
  empty: string;
}) {
  const visible = rows.filter((row) => row.value > 0);
  if (!visible.length) return <p className="oc-quiet">{empty}</p>;
  const max = Math.max(...visible.map((row) => row.value));
  return (
    <ol className="oc-ranked">
      {visible.map((row) => (
        <li
          key={row.key}
          style={{ "--share": row.value / max } as CSSProperties}
        >
          {row.photo}
          <span>{row.name}</span>
          <b>{row.text}</b>
          <i aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

export function GoLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="oc-go" to={to}>
      {children}
      <Icon name="next" />
    </Link>
  );
}

export type { IconName };
