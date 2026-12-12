import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useRef } from "react";

export type Spot = { lat: number; lng: number };

// Egypt, with a little room: the pin can't be dropped outside it.
const EGYPT = L.latLngBounds([21.7, 24.6], [31.9, 37.1]);
const CAIRO: L.LatLngTuple = [30.0444, 31.2357];

/**
 * The checkout map (OpenStreetMap through Leaflet, no key and no cost).
 * Tap or drag the pin; each move reports the spot. Loaded only on checkout,
 * through React.lazy, so the shop never downloads it.
 */
export default function LocationMap({
  spot,
  onMove,
}: {
  spot: Spot | null;
  onMove: (spot: Spot) => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.Marker | null>(null);
  const report = useRef(onMove);
  report.current = onMove;

  useEffect(() => {
    if (!box.current) return;
    const view = L.map(box.current, {
      center: spot ? [spot.lat, spot.lng] : CAIRO,
      zoom: spot ? 16 : 11,
      minZoom: 5,
      maxBounds: EGYPT,
      maxBoundsViscosity: 1,
      zoomControl: true,
      attributionControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(view);
    const icon = L.divIcon({
      className: "map-pin",
      html: '<span class="map-pin-hole"></span>',
      iconSize: [34, 34],
      iconAnchor: [17, 30],
    });
    const place = (at: L.LatLng) => {
      if (!EGYPT.contains(at)) return;
      if (!pin.current) {
        pin.current = L.marker(at, {
          icon,
          draggable: true,
          keyboard: true,
          title: "Your delivery spot",
        }).addTo(view);
        pin.current.on("dragend", () => {
          const moved = pin.current!.getLatLng();
          report.current({ lat: moved.lat, lng: moved.lng });
        });
      } else pin.current.setLatLng(at);
      report.current({ lat: at.lat, lng: at.lng });
    };
    view.on("click", (event: L.LeafletMouseEvent) => place(event.latlng));
    if (spot) place(L.latLng(spot.lat, spot.lng));
    map.current = view;
    return () => {
      view.remove();
      map.current = null;
      pin.current = null;
    };
    // The map is built once; later spots arrive through the effect below.
  }, []);

  // A spot from outside (the "use my location" button) moves the pin there.
  useEffect(() => {
    const view = map.current;
    if (!view || !spot) return;
    const at = L.latLng(spot.lat, spot.lng);
    if (pin.current && pin.current.getLatLng().equals(at)) return;
    view.fire("click", { latlng: at });
    view.setView(at, Math.max(view.getZoom(), 16));
  }, [spot]);

  return (
    <div
      ref={box}
      className="location-map"
      role="application"
      aria-label="Map. Tap where the courier should come; drag the pin to adjust."
    />
  );
}
