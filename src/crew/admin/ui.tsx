import { useEffect, useRef, useState, type ReactNode } from "react";

/** The brand guide's colours, brightened where needed for a dark ground. */
export const SERIES = [
  "#fec452", // gold
  "#ec3a93", // pink
  "#cfdd28", // lime
  "#6f9bff", // CREW blue, lifted for contrast on the night sky
  "#b9a3ff", // dream lilac
  "#ff8a3d", // acid orange
  "#fdd7f9", // light pink
];

const reducedMotion = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.dataset.graphics === "still");

/** Counts a number up from where it was to where it is (ease-out, ~0.9 s). */
export function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0));
  const from = useRef(value);
  useEffect(() => {
    if (reducedMotion() || !Number.isFinite(target)) {
      from.current = target;
      setValue(target);
      return undefined;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      const next = origin + (target - origin) * eased;
      from.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function Kpi({
  label,
  value,
  format,
  note,
  tone = "neutral",
  index = 0,
}: {
  label: string;
  value: number;
  format: (value: number) => string;
  note: string;
  tone?: "neutral" | "good" | "watch";
  index?: number;
}) {
  const shown = useCountUp(value);
  return (
    <article
      className={`oc-kpi tone-${tone}`}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="oc-kpi-label">{label}</span>
      {/* Screen readers get the final figure, not every frame of the count. */}
      <strong aria-hidden="true">{format(shown)}</strong>
      <strong className="visually-hidden">{format(value)}</strong>
      <small>{note}</small>
    </article>
  );
}

export function Panel({
  kicker,
  title,
  children,
  action,
  className = "",
  index = 0,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <section
      className={`oc-panel ${className}`}
      style={{ "--i": index } as React.CSSProperties}
    >
      <header className="oc-panel-head">
        <div>
          <p className="oc-kicker">{kicker}</p>
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** A ring of segments; the legend carries the numbers for everyone. */
export function Donut({
  rows,
  format,
  label,
  empty = "Nothing to show yet",
}: {
  rows: Array<{ key: string; label: string; value: number }>;
  format: (value: number) => string;
  label: string;
  empty?: string;
}) {
  const visible = rows.filter((row) => row.value > 0);
  const total = visible.reduce((sum, row) => sum + row.value, 0);
  if (!total) return <p className="admin-empty-chart">{empty}</p>;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="oc-donut">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="oc-donut-track" cx="60" cy="60" r={radius} />
        {visible.map((row, index) => {
          const length = (row.value / total) * circumference;
          const segment = (
            <circle
              key={row.key}
              className="oc-donut-seg"
              cx="60"
              cy="60"
              r={radius}
              stroke={SERIES[index % SERIES.length]}
              strokeDasharray={`${Math.max(0, length - 1.5)} ${circumference}`}
              strokeDashoffset={-offset}
              style={{ "--i": index } as React.CSSProperties}
            />
          );
          offset += length;
          return segment;
        })}
        <text x="60" y="57" className="oc-donut-total">
          {format(total)}
        </text>
        <text x="60" y="73" className="oc-donut-caption">
          {label}
        </text>
      </svg>
      <ul className="oc-legend">
        {visible.map((row, index) => (
          <li key={row.key}>
            <i style={{ background: SERIES[index % SERIES.length] }} />
            <span>{row.label}</span>
            <b>{format(row.value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Small sparkline for the hero card. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const step = 200 / (values.length - 1);
  const d = values
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${(i * step).toFixed(1)} ${(46 - (v / max) * 42).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      className="oc-spark"
      viewBox="0 0 200 48"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={`${d} L200 48 L0 48 Z`} className="oc-spark-fill" />
      <path d={d} className="oc-spark-line" pathLength={1} />
    </svg>
  );
}

const ICONS: Record<string, ReactNode> = {
  overview: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-25 12 12)" />
    </>
  ),
  orders: (
    <>
      <path d="M5 7h14l-1.4 11.2a1.5 1.5 0 0 1-1.5 1.3H7.9a1.5 1.5 0 0 1-1.5-1.3Z" />
      <path d="M9 9V6.5a3 3 0 0 1 6 0V9" />
    </>
  ),
  products: (
    <>
      <path d="M8.5 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4.5-3a3.5 3.5 0 0 1-7 0Z" />
    </>
  ),
  audience: (
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="8" r="2.3" />
      <path d="M15.5 13.6A4.5 4.5 0 0 1 21 18" />
    </>
  ),
  growth: (
    <>
      <path d="M4 18 9.5 12l3.5 3L20 7" />
      <path d="M15 7h5v5" />
    </>
  ),
  system: (
    <>
      <path d="M4 12h3l2-5 4 10 2-5h5" />
    </>
  ),
  back: <path d="M14 6 8 12l6 6" />,
};

export function Icon({ name }: { name: keyof typeof ICONS | string }) {
  return (
    <svg
      className="oc-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
