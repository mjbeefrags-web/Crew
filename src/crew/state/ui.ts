import { create } from "zustand";

type CrewUi = {
  cartOpen: boolean;
  menuOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  setMenu: (open: boolean) => void;
};

export const useCrewUi = create<CrewUi>((set) => ({
  cartOpen: false,
  menuOpen: false,
  openCart: () => set({ cartOpen: true, menuOpen: false }),
  closeCart: () => set({ cartOpen: false }),
  setMenu: (open) => set({ menuOpen: open }),
}));
