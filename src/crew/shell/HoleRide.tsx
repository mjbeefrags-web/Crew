import { lazy, Suspense } from "react";
import { editorialFor, editorials } from "../data/editorial";
import { loadWorld } from "../lib/carry";
import { useCrewUi } from "../state/ui";

const World = lazy(() => loadWorld().then((m) => ({ default: m.World })));

/** The ride through all five worlds, over whatever page it was started from
 *  (lib/carry.ts). Closing it comes back to that page. */
export function HoleRide() {
  const ride = useCrewUi((state) => state.ride);
  const setRide = useCrewUi((state) => state.setRide);
  if (!ride) return null;
  return (
    <Suspense fallback={null}>
      <World
        editorial={editorialFor(ride.slug) ?? editorials[0]!}
        carry
        crossing={ride.crossing}
        onClose={() => {
          ride.crossing?.cancel();
          setRide(null);
        }}
      />
    </Suspense>
  );
}
