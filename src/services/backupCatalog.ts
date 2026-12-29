import { create } from "zustand";
import type { Product } from "../domain/product";
import { ApiError } from "./apiClient";

/**
 * The shop's backup copy. Every deploy saves the live catalogue next to the
 * site (scripts/snapshot-catalog.mjs -> /catalog-snapshot.json). When the
 * API cannot be reached (network error or a 5xx), the catalogue hooks fall
 * back to that copy so visitors still see the pieces, and `useBackup` tells
 * the layout to say that ordering is paused (CrewLayout's BackupNotice).
 * Real data only, labelled with when it was saved; never used for checkout.
 */
type Snapshot = { takenAt: string; items: Product[] };

export const useBackup = create<{ since: string | null }>(() => ({
  since: null,
}));

let snapshot: Promise<Snapshot | null> | null = null;
const load = () =>
  (snapshot ??= fetch("/catalog-snapshot.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data: Snapshot | null) =>
      data && Array.isArray(data.items) && data.items.length ? data : null,
    )
    .catch(() => null));

/** Down, as opposed to a normal answer such as 404 or 422. 429 is Cloudflare
 *  over its daily number of requests: the pages still open, the API doesn't. */
export const unreachable = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.status === 0 ||
  error.status === 429 ||
  error.status >= 500;

/** Answer from the backup copy, or rethrow when there is none to give. */
export async function fromBackup<T>(
  error: unknown,
  pick: (items: Product[]) => T,
): Promise<T> {
  if (typeof window === "undefined" || !unreachable(error)) throw error;
  const saved = await load();
  if (!saved) throw error;
  useBackup.setState({ since: saved.takenAt });
  return pick(saved.items);
}

/** The API answered again: leave backup mode. */
export function backOnline() {
  if (useBackup.getState().since) useBackup.setState({ since: null });
}
