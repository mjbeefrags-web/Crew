import { create } from "zustand";
import type { CartLine } from "../domain/commerce";
import { API_MODE } from "../config/runtime";
import { apiCommerceService } from "../services/apiCommerceService";

const CART_KEY = "arcfield-bag"; // Retained for backward compatibility with the M2.1 Crewww showroom.
const BAG_KEY = "crewww-bag-v1";
const WISHLIST_KEY = "arcfield-wishlist";

function readArray<T>(key: string, guard: (value: unknown) => value is T): T[] {
  // The store is also imported during build-time prerendering, where there is
  // no browser storage. The prerendered page always starts with an empty bag.
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter(guard) : [];
  } catch {
    return [];
  }
}

const isLine = (value: unknown): value is CartLine =>
  Boolean(
    value &&
    typeof value === "object" &&
    typeof (value as CartLine).productId === "string" &&
    typeof (value as CartLine).size === "string" &&
    typeof (value as CartLine).color === "string" &&
    Number.isInteger((value as CartLine).quantity) &&
    (value as CartLine).quantity > 0,
  );

function persistCart(lines: CartLine[]) {
  try {
    window.localStorage.setItem(BAG_KEY, JSON.stringify(lines));
    window.localStorage.setItem(CART_KEY, JSON.stringify(lines));
  } catch {
    /* keep the in-memory bag usable */
  }
  window.dispatchEvent(
    new CustomEvent("arcfield:bag-updated", {
      detail: lines.reduce((total, line) => total + line.quantity, 0),
    }),
  );
}

function mergeLines(current: CartLine[], line: CartLine): CartLine[] {
  const items = [...current];
  const match = items.findIndex(
    (item) =>
      item.productId === line.productId &&
      item.size === line.size &&
      item.color === line.color,
  );
  if (match >= 0)
    items[match] = {
      ...items[match],
      quantity: items[match].quantity + line.quantity,
    };
  else items.push(line);
  return items;
}

function persistWishlist(items: string[]) {
  try {
    window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
  } catch {
    /* keep the in-memory list usable */
  }
}

type CommerceState = {
  cartLines: CartLine[];
  wishlist: string[];
  addCartLine: (line: CartLine) => void;
  setLineQuantity: (index: number, quantity: number) => void;
  removeCartLine: (index: number) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  setRemoteCart: (lines: CartLine[]) => void;
  setRemoteWishlist: (items: string[]) => void;
  resetForTests: () => void;
};

// The bag is mirrored locally in both modes: the server cart is authoritative
// when it responds, but a reload must never empty a shopper's selection while
// the request is in flight (or if the guest session cannot be restored).
const initialCart = () => {
  const mirror = readArray<CartLine>(BAG_KEY, isLine);
  const legacy = readArray<CartLine>(CART_KEY, isLine);
  return mirror.length ? mirror : legacy;
};
const initialWishlist = () =>
  API_MODE
    ? []
    : readArray<string>(
        WISHLIST_KEY,
        (value): value is string => typeof value === "string",
      );
const signalApiFailure = (error: unknown) =>
  window.dispatchEvent(
    new CustomEvent("crewww:api-error", {
      detail: {
        message:
          error instanceof Error
            ? error.message
            : "The store could not be reached.",
      },
    }),
  );
// Cart changes go one at a time, in order. The first one gives this browser
// its cart, so two quick adds side by side would make two carts and lose one.
let lastChange: Promise<unknown> = Promise.resolve();
const inOrder = (change: () => Promise<CartLine[]>): Promise<CartLine[]> => {
  const next = lastChange.then(change, change);
  lastChange = next;
  return next;
};
const setRemoteBag = (
  lines: CartLine[],
  set: (next: Partial<CommerceState>) => void,
) => {
  persistCart(lines);
  set({ cartLines: lines });
  window.dispatchEvent(
    new CustomEvent("arcfield:bag-updated", {
      detail: lines.reduce((total, line) => total + line.quantity, 0),
    }),
  );
};

export const useCommerceStore = create<CommerceState>((set, get) => ({
  cartLines: initialCart(),
  wishlist: initialWishlist(),
  addCartLine: (line) => {
    const optimistic = mergeLines(get().cartLines, line);
    persistCart(optimistic);
    set({ cartLines: optimistic });
    // The mushroom crew high-fives on every add (header companions).
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("crew:add-to-cart"));
    }
    if (API_MODE) {
      void inOrder(() => apiCommerceService.addCartLine(line))
        .then((lines) => setRemoteBag(lines, set))
        .catch(signalApiFailure);
    }
  },
  setLineQuantity: (index, quantity) => {
    const items = get().cartLines.map((line, lineIndex) =>
      lineIndex === index
        ? { ...line, quantity: Math.max(1, Math.floor(quantity)) }
        : line,
    );
    persistCart(items);
    set({ cartLines: items });
    if (API_MODE) {
      const line = get().cartLines[index];
      if (!line) return;
      void inOrder(() =>
        apiCommerceService.setCartLineQuantity(
          line,
          Math.max(1, Math.floor(quantity)),
        ),
      )
        .then((lines) => setRemoteBag(lines, set))
        .catch(signalApiFailure);
    }
  },
  removeCartLine: (index) => {
    const removedLine = get().cartLines[index];
    const items = get().cartLines.filter((_, lineIndex) => lineIndex !== index);
    persistCart(items);
    set({ cartLines: items });
    if (API_MODE) {
      const line = removedLine;
      if (!line) return;
      void inOrder(() => apiCommerceService.removeCartLine(line))
        .then((lines) => setRemoteBag(lines, set))
        .catch(signalApiFailure);
    }
  },
  clearCart: () => {
    persistCart([]);
    set({ cartLines: [] });
    if (API_MODE) {
      void inOrder(() => apiCommerceService.clearCart())
        .then((lines) => setRemoteBag(lines, set))
        .catch(signalApiFailure);
    }
  },
  toggleWishlist: (productId) => {
    if (API_MODE) {
      const saved = get().wishlist.includes(productId);
      void apiCommerceService
        .setWishlist(productId, !saved)
        .then((items) => set({ wishlist: items }))
        .catch(signalApiFailure);
      return;
    }
    const items = get().wishlist.includes(productId)
      ? get().wishlist.filter((id) => id !== productId)
      : [...get().wishlist, productId];
    persistWishlist(items);
    set({ wishlist: items });
  },
  setRemoteCart: (lines) => setRemoteBag(lines, set),
  setRemoteWishlist: (items) => set({ wishlist: items }),
  resetForTests: () => {
    persistCart([]);
    persistWishlist([]);
    set({ cartLines: [], wishlist: [] });
  },
}));
