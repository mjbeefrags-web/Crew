import { formatMoneyMinor } from "../../utils/formatMoneyMinor";
import { displayName } from "../../utils/displayName";
import { displayCase } from "../data/editorial";

export { displayName };

/** The shop sells in one currency. */
export const money = (minor: number) => formatMoneyMinor(minor, "EGP");

export const count = (value: number) =>
  Math.round(value).toLocaleString("en-US");

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${count(n)} ${n === 1 ? one : many}`;

/** "+12%", "−8%", or nothing when there is no earlier figure to compare. */
export function change(now: number, before: number): string | undefined {
  if (!before) return undefined;
  const percent = Math.round(((now - before) / before) * 100);
  if (!percent) return "No change";
  return `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`;
}

const valid = (iso: string) => Number.isFinite(Date.parse(iso));

/** Dates and times read in the viewer's own time zone. */
export const day = (iso: string) =>
  valid(iso)
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(new Date(iso).getFullYear() === new Date().getFullYear()
          ? {}
          : { year: "numeric" }),
      })
    : "";

export const dayTime = (iso: string) =>
  valid(iso)
    ? `${day(iso)}, ${new Date(iso).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : "";

export function ago(iso: string, now = Date.now()): string {
  if (!valid(iso)) return "";
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${plural(hours, "hour")} ago`;
  return `${plural(Math.round(hours / 24), "day")} ago`;
}

/**
 * Why something failed, in words. A browser that gets no answer at all says
 * "Failed to fetch", "Load failed" or "NetworkError", depending on its maker.
 */
export function problemText(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return !message || /failed to fetch|load failed|networkerror/i.test(message)
    ? "The store’s service didn’t answer. Check your connection and try again."
    : message;
}

/** UUIDs shorten to their first block, as in the customer's emails. */
export const orderRef = (id: string) =>
  id.length > 16 ? id.slice(0, 8).toUpperCase() : id;

/** Collections are stored as "CREWWW / NAME"; the retired name isn't shown. */
export const collectionName = (name: string) =>
  displayCase(name.replace(/^CREWWW \/ /i, ""));

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * One CSV cell. A leading =, +, -, @, tab or return would run as a formula in
 * a spreadsheet, and customers type some of these values, so it gets a quote.
 */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe =
    typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  // The mark tells Excel the file is UTF-8, so names keep their letters.
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
