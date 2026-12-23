/**
 * One try at buying, remembered until the shop has answered it.
 *
 * The key goes with every request for this order, so pressing the button
 * twice, or again after a lost connection, can never order twice: the shop
 * returns the order it already has. `unsure` means a request left and no
 * answer came back, so the order may exist.
 *
 * What the customer typed is kept beside it, so a reload doesn't empty the
 * form. Both live in sessionStorage: this tab only, gone when it closes or
 * the order is placed.
 */
const ATTEMPT = "crewww-checkout-attempt";
const DRAFT = "crewww-checkout-draft";

type Attempt = { key: string; unsure: boolean };
export type Draft = Partial<Record<(typeof DRAFT_FIELDS)[number], string>>;

export const DRAFT_FIELDS = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "region",
  "city",
  "address",
  "address2",
  "postcode",
  "latitude",
  "longitude",
] as const;

// Private windows can refuse storage; the page then still works, it only
// forgets on reload.
let unsaved: Attempt | null = null;

function read(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(
      window.sessionStorage.getItem(key) ?? "null",
    );
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* kept in memory only */
  }
}

export function readAttempt(): Attempt | null {
  const saved = read(ATTEMPT);
  if (saved && typeof saved.key === "string" && saved.key.length >= 32)
    return { key: saved.key, unsure: saved.unsure === true };
  return unsaved;
}

/** The current try, or a new one. Marked unsure until `settleAttempt`. */
export function beginAttempt(): string {
  const key = readAttempt()?.key ?? crypto.randomUUID();
  unsaved = { key, unsure: true };
  write(ATTEMPT, unsaved);
  return key;
}

/** The shop answered, and no order was placed: the same try can go on. */
export function settleAttempt() {
  const attempt = readAttempt();
  if (!attempt) return;
  unsaved = { ...attempt, unsure: false };
  write(ATTEMPT, unsaved);
}

/** The order is placed (or the try is abandoned): the next one is new. */
export function endAttempt() {
  unsaved = null;
  write(ATTEMPT, null);
}

export function readDraft(): Draft {
  const saved = read(DRAFT) ?? {};
  const draft: Draft = {};
  for (const name of DRAFT_FIELDS) {
    const value = saved[name];
    if (typeof value === "string" && value) draft[name] = value;
  }
  return draft;
}

export function saveDraft(form: HTMLFormElement) {
  const data = new FormData(form);
  // A field that isn't on the page (a saved address is chosen) keeps its text.
  const draft: Draft = readDraft();
  for (const name of DRAFT_FIELDS)
    if (data.has(name)) draft[name] = String(data.get(name) ?? "");
  write(DRAFT, draft);
}

export const clearDraft = () => write(DRAFT, null);

type Piece = { size: string; color: string; quantity: number };

/** Whether an order holds the same pieces as the cart does now. */
export function samePieces(
  order: readonly Piece[],
  cart: readonly Piece[],
): boolean {
  const list = (pieces: readonly Piece[]) =>
    pieces
      .map((piece) => `${piece.size}|${piece.color}|${piece.quantity}`)
      .sort()
      .join("\n");
  return list(order) === list(cart);
}
