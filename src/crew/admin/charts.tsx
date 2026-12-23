import { useId, useLayoutEffect, useRef, useState } from "react";

type Point = { key: string; label: string; value: number };

const HEIGHT = 240;
const TOP = 14;
const BOTTOM = 28;
const LEFT = 58;
const RIGHT = 12;

/** A round number at or above the largest value, even enough
 *  that its half is a round number too. */
export function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 6, 8, 10].find((n) => n * power >= value) ?? 10;
  return step * power;
}

/**
 * One series over time, as a line or as columns. It is drawn at the size it is
 * shown, so text and strokes never stretch. Point, tap, or use the arrow keys
 * to read a day; the same figures are in the table underneath.
 */
export function TimeChart({
  name,
  points,
  format,
  axis = format,
  kind = "line",
}: {
  /** What is measured and over which period, for the summary and table. */
  name: string;
  points: Point[];
  format: (value: number) => string;
  /** Shorter wording for the scale. */
  axis?: (value: number) => string;
  kind?: "line" | "columns";
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const hint = useId();

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const measure = () => setWidth(Math.max(240, element.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...points.map((point) => point.value)));
  const base = HEIGHT - BOTTOM;
  const slot = (width - LEFT - RIGHT) / Math.max(1, points.length);
  const x = (index: number) => LEFT + slot * (index + 0.5);
  const y = (value: number) => base - (value / max) * (base - TOP);
  const line = points
    .map(
      (p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`,
    )
    .join("");
  const labels = Math.max(2, Math.min(7, Math.floor((width - LEFT) / 84)));
  const every = Math.max(1, Math.ceil(points.length / labels));
  const shown = active === null ? undefined : points[active];
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const clamp = (index: number) =>
    Math.max(0, Math.min(points.length - 1, index));
  const bar = Math.max(2, Math.min(24, slot - 2));

  return (
    <div className="oc-chart">
      <div
        ref={box}
        className="oc-chart-box"
        role="group"
        tabIndex={0}
        aria-label={`${name}. Total ${format(total)}.`}
        aria-describedby={hint}
        onPointerMove={(event) => {
          const left = event.currentTarget.getBoundingClientRect().left;
          setActive(clamp(Math.floor((event.clientX - left - LEFT) / slot)));
        }}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          const last = points.length - 1;
          const to = {
            ArrowLeft: clamp((active ?? last + 1) - 1),
            ArrowRight: clamp((active ?? -1) + 1),
            Home: 0,
            End: last,
          }[event.key];
          if (to === undefined) return;
          event.preventDefault();
          setActive(to);
        }}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {[0, 0.5, 1].map((part) => (
            <g key={part}>
              <line
                className="oc-chart-grid"
                x1={LEFT}
                x2={width - RIGHT}
                y1={y(max * part)}
                y2={y(max * part)}
              />
              <text x={LEFT - 10} y={y(max * part) + 4} textAnchor="end">
                {axis(max * part)}
              </text>
            </g>
          ))}
          {shown && (
            <line
              className="oc-chart-cursor"
              x1={x(active!)}
              x2={x(active!)}
              y1={TOP}
              y2={base}
            />
          )}
          {kind === "columns" ? (
            points.map((point, index) => (
              <rect
                key={point.key}
                className={
                  active === index ? "oc-chart-bar is-active" : "oc-chart-bar"
                }
                x={x(index) - bar / 2}
                y={y(point.value)}
                width={bar}
                height={Math.max(0, base - y(point.value))}
                rx={Math.min(3, bar / 2)}
              />
            ))
          ) : (
            <>
              {points.length > 1 && (
                <path
                  className="oc-chart-area"
                  d={`${line}L${x(points.length - 1).toFixed(1)} ${base}L${x(0).toFixed(1)} ${base}Z`}
                />
              )}
              <path className="oc-chart-line" d={line} />
              {shown && (
                <circle
                  className="oc-chart-dot"
                  cx={x(active!)}
                  cy={y(shown.value)}
                  r="5"
                />
              )}
            </>
          )}
          {points.map((point, index) =>
            // Counted from today backwards, so the newest day is always named.
            (points.length - 1 - index) % every === 0 ? (
              <text
                key={point.key}
                x={Math.min(x(index), width - RIGHT)}
                y={HEIGHT - 8}
                textAnchor={x(index) + 30 > width ? "end" : "middle"}
              >
                {point.label}
              </text>
            ) : null,
          )}
        </svg>
        {shown && (
          <p
            className="oc-chart-tip"
            style={{
              transform: `translateX(${Math.round(
                Math.min(Math.max(x(active!) - 60, LEFT), width - 132),
              )}px)`,
            }}
          >
            <strong>{format(shown.value)}</strong>
            {shown.label}
          </p>
        )}
        <span id={hint} className="visually-hidden">
          Use the left and right arrow keys to read each day.
        </span>
        <span className="visually-hidden" aria-live="polite">
          {shown ? `${shown.label}: ${format(shown.value)}` : ""}
        </span>
      </div>
      <details className="oc-more">
        <summary>Show as a table</summary>
        <div className="oc-chart-table">
          <table className="oc-table is-plain">
            <caption className="visually-hidden">{name}</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col" className="is-number">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((point) => (
                <tr key={point.key}>
                  <td>{point.label}</td>
                  <td className="is-number">{format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
