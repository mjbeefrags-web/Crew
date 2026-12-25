import type { Crossing } from "../horizon/crossing";
import { useUiStore } from "../../state/uiStore";
import { editorials } from "../data/editorial";
import { useCrewUi } from "../state/ui";
import { worldOf } from "../world/laws";

export const loadWorld = () => import("../pages/World");
const loadCrossing = () => import("../horizon/crossing");

/** The worlds' code and the first one's art, as soon as a way in is pointed at. */
export const readyToCarry = () => {
  void loadWorld().catch(() => undefined);
  void loadCrossing().catch(() => undefined);
  void import("../world/art").then(
    (m) => m.preloadArt(editorials[0]!.slug),
    () => undefined,
  );
};

let underway = false;
/**
 * Into the black hole and through all five worlds (shell/HoleRide.tsx).
 * `origin` is the middle of the hole on screen; `root` is what falls into it.
 */
export async function carryMe(
  origin: { x: number; y: number },
  root?: HTMLElement,
) {
  if (underway) return;
  underway = true;
  readyToCarry();
  let crossing: Crossing | null = null;
  try {
    const { slug } = editorials[0]!;
    const to = worldOf(slug);
    const { startCrossing } = await loadCrossing();
    if (to)
      crossing = startCrossing(
        origin,
        root ?? document.getElementById("main"),
        to,
      );
    await Promise.all([loadWorld(), crossing?.dark]);
    useCrewUi.getState().setRide({ slug, crossing });
  } catch {
    crossing?.cancel();
    useUiStore
      .getState()
      .showNotice(
        "The worlds could not be loaded. Check your connection and try again.",
      );
  } finally {
    underway = false;
  }
}

/** The middle of the hole a scene is showing, in CSS pixels on screen. */
export function middleOf(
  canvas: Element | null | undefined,
  placement: {
    wide: readonly [number, number];
    narrow: readonly [number, number];
  },
) {
  const box = canvas?.getBoundingClientRect();
  if (!box?.width) return { x: innerWidth / 2, y: innerHeight / 2 };
  const [x, y] = box.width >= 760 ? placement.wide : placement.narrow;
  return { x: box.left + box.width * x, y: box.top + box.height * y };
}
