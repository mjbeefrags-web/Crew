import { create } from "zustand";
import type { Crossing } from "../horizon/crossing";

/** A ride through the five worlds, started from the black hole. `crossing` is
 *  the way in, still on screen; null when there was no animation. */
export type HoleRide = { slug: string; crossing: Crossing | null };

type CrewUi = {
  cartOpen: boolean;
  menuOpen: boolean;
  /** The black hole's own map of the site. */
  guideOpen: boolean;
  ride: HoleRide | null;
  openCart: () => void;
  closeCart: () => void;
  setMenu: (open: boolean) => void;
  setGuide: (open: boolean) => void;
  setRide: (ride: HoleRide | null) => void;
};

export const useCrewUi = create<CrewUi>((set) => ({
  cartOpen: false,
  menuOpen: false,
  guideOpen: false,
  ride: null,
  openCart: () => set({ cartOpen: true, menuOpen: false, guideOpen: false }),
  closeCart: () => set({ cartOpen: false }),
  setMenu: (open) => set({ menuOpen: open }),
  setGuide: (open) => set({ guideOpen: open, menuOpen: false }),
  setRide: (ride) => set({ ride, guideOpen: false, menuOpen: false }),
}));
