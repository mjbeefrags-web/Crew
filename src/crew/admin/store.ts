import { create } from "zustand";
import type { MetricRange } from "../../domain/admin";

export type Toast = { id: number; tone: "done" | "failed"; text: string };

const FOLDED_KEY = "crew-admin-folded";
const readFolded = () => {
  try {
    return window.localStorage.getItem(FOLDED_KEY) === "1";
  } catch {
    return false;
  }
};

let nextToast = 0;

/** What the console's frame and pages share: the period, search and notices. */
export const useConsoleStore = create<{
  range: MetricRange;
  setRange: (range: MetricRange) => void;
  folded: boolean;
  toggleFolded: () => void;
  searching: boolean;
  setSearching: (searching: boolean) => void;
  toasts: Toast[];
  notify: (tone: Toast["tone"], text: string) => void;
  dismiss: (id: number) => void;
}>((set) => ({
  range: 30,
  setRange: (range) => set({ range }),
  folded: readFolded(),
  toggleFolded: () =>
    set(({ folded }) => {
      try {
        window.localStorage.setItem(FOLDED_KEY, folded ? "0" : "1");
      } catch {
        /* the sidebar still folds, it just isn't remembered */
      }
      return { folded: !folded };
    }),
  searching: false,
  setSearching: (searching) => set({ searching }),
  toasts: [],
  notify: (tone, text) =>
    set(({ toasts }) => ({
      toasts: [...toasts.slice(-2), { id: (nextToast += 1), tone, text }],
    })),
  dismiss: (id) =>
    set(({ toasts }) => ({ toasts: toasts.filter((t) => t.id !== id) })),
}));
