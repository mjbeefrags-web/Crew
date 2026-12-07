/**
 * Money display for CREW.
 *
 * Amounts and currency always come from the backend. Nothing here converts
 * between currencies: if the API says USD, the page says USD. The owner has
 * chosen EGP; the switch happens in the catalogue data, not in this file.
 */
const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, fraction: number) {
  const key = `${currency}:${fraction}`;
  let value = formatters.get(key);
  if (!value) {
    try {
      value = new Intl.NumberFormat("en-EG", {
        style: "currency",
        currency,
        minimumFractionDigits: fraction,
        maximumFractionDigits: fraction,
      });
    } catch {
      value = new Intl.NumberFormat("en-EG", {
        minimumFractionDigits: fraction,
        maximumFractionDigits: fraction,
      });
    }
    formatters.set(key, value);
  }
  return value;
}

/** Formats a major-unit amount (88 = 88.00) in the backend's currency. */
export function formatPrice(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fraction = Math.round(safe * 100) % 100 === 0 ? 0 : 2;
  return formatter(currency || "USD", fraction).format(safe);
}

/** Formats integer minor units (8800 = 88.00). */
export function formatMinor(minor: number, currency: string): string {
  return formatPrice(Math.round(minor) / 100, currency);
}

export const toMinor = (amount: number) => Math.round(amount * 100);
