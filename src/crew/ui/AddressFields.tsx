import { lazy, Suspense, useEffect, useRef, useState } from "react";

import {
  GOVERNORATE_NAMES,
  GOVERNORATES,
  matchGovernorate,
} from "../lib/egypt";
import type { Spot } from "./LocationMap";

const LocationMap = lazy(() => import("./LocationMap"));
const SOMEWHERE_ELSE = "__other";

type Saved = {
  line1?: string;
  line2?: string;
  city?: string;
  region?: string;
  postal_code?: string;
  latitude?: number | null;
  longitude?: number | null;
};

type Errors = Partial<
  Record<"address" | "city" | "region" | "postcode", string>
>;

/** What OpenStreetMap knows about a spot: street, district, governorate. */
async function lookUp(spot: Spot, signal: AbortSignal) {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: spot.lat.toFixed(6),
    lon: spot.lng.toFixed(6),
    zoom: "18",
    addressdetails: "1",
    "accept-language": "en",
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(String(response.status));
  const data = (await response.json()) as {
    address?: Record<string, string>;
  };
  const a = data.address ?? {};
  return {
    street: [a.house_number, a.road].filter(Boolean).join(" "),
    places: [
      a.suburb,
      a.city_district,
      a.neighbourhood,
      a.quarter,
      a.city,
      a.town,
      a.village,
    ].filter(Boolean) as string[],
    governorate: matchGovernorate(a.state ?? a.province ?? a.city ?? ""),
    postcode: /^\d{5}$/.test(a.postcode ?? "") ? a.postcode : undefined,
  };
}

function Problem({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="field-error">
      {text}
    </p>
  ) : null;
}

/**
 * The delivery address: a map pin that fills the rest in, then dropdowns for
 * the governorate and city, and the street and flat by hand. Everything is a
 * plain form field, so the checkout reads it with FormData as before.
 */
export function AddressFields({
  saved,
  errors,
  onEdit,
}: {
  saved?: Saved;
  errors: Errors;
  /** After any change here, including the ones a map pin makes. */
  onEdit?: () => void;
}) {
  const savedSpot =
    saved?.latitude != null && saved?.longitude != null
      ? { lat: saved.latitude, lng: saved.longitude }
      : null;
  const [spot, setSpot] = useState<Spot | null>(savedSpot);
  const [showMap, setShowMap] = useState(Boolean(savedSpot));
  const [governorate, setGovernorate] = useState(
    matchGovernorate(saved?.region ?? "") ?? "",
  );
  const cities = GOVERNORATES[governorate] ?? [];
  const savedCityListed = saved?.city && cities.includes(saved.city);
  const [city, setCity] = useState(
    savedCityListed ? saved!.city! : saved?.city ? SOMEWHERE_ELSE : "",
  );
  const [otherCity, setOtherCity] = useState(
    savedCityListed ? "" : (saved?.city ?? ""),
  );
  const [street, setStreet] = useState(saved?.line1 ?? "");
  const [postcode, setPostcode] = useState(saved?.postal_code ?? "");
  const [status, setStatus] = useState("");
  const streetTouched = useRef(Boolean(saved?.line1));

  // A new pin: ask OpenStreetMap what's there, once the pin settles.
  useEffect(() => {
    if (
      !spot ||
      (savedSpot && spot.lat === savedSpot.lat && spot.lng === savedSpot.lng)
    )
      return;
    const stop = new AbortController();
    setStatus("Finding the address at your pin…");
    const timer = window.setTimeout(() => {
      lookUp(spot, stop.signal)
        .then((found) => {
          if (found.governorate) {
            setGovernorate(found.governorate);
            const list = GOVERNORATES[found.governorate];
            const match = found.places.find((place) =>
              list.some((name) => name.toLowerCase() === place.toLowerCase()),
            );
            if (match) {
              setCity(
                list.find(
                  (name) => name.toLowerCase() === match.toLowerCase(),
                )!,
              );
            } else if (found.places[0]) {
              setCity(SOMEWHERE_ELSE);
              setOtherCity(found.places[0]);
            }
          }
          if (found.street && !streetTouched.current) setStreet(found.street);
          if (found.postcode)
            setPostcode((current) => current || found.postcode!);
          setStatus(
            found.governorate
              ? "We filled in what the map knows. Check it, and add the building and flat."
              : "Pin saved. Fill in the address below.",
          );
        })
        .catch((error: unknown) => {
          if ((error as Error).name !== "AbortError")
            setStatus(
              "Pin saved. We couldn't look up the address, so fill it in below.",
            );
        });
    }, 700);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
    // savedSpot is fixed for this form's life.
  }, [spot]);

  const edited = useRef(onEdit);
  useEffect(() => {
    edited.current = onEdit;
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else edited.current?.();
  }, [spot, governorate, city, otherCity, street, postcode]);

  // The map echoes every pin it places; only a real move counts.
  const movePin = (next: Spot) =>
    setSpot((current) =>
      current &&
      Math.abs(current.lat - next.lat) < 1e-7 &&
      Math.abs(current.lng - next.lng) < 1e-7
        ? current
        : next,
    );

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setStatus("This browser can't share its location. Tap the map instead.");
      return;
    }
    setShowMap(true);
    setStatus("Asking your phone where you are…");
    navigator.geolocation.getCurrentPosition(
      (position) =>
        setSpot({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }),
      () =>
        setStatus(
          "Location wasn't shared. Tap the map where we should deliver.",
        ),
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  };

  return (
    <>
      <div className="field-wide location-pick">
        <div className="location-pick-head">
          <span className="field-label">Pin your door on the map</span>
          <span className="field-optional">
            (optional, helps the courier find you)
          </span>
        </div>
        <div className="location-pick-actions">
          <button
            type="button"
            className="btn btn--light btn--small"
            onClick={useMyLocation}
          >
            Use my location
          </button>
          {!showMap && (
            <button
              type="button"
              className="link"
              onClick={() => setShowMap(true)}
            >
              Choose on the map
            </button>
          )}
          {spot && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setSpot(null);
                setStatus("Pin removed.");
              }}
            >
              Remove the pin
            </button>
          )}
        </div>
        {showMap && (
          <Suspense
            fallback={
              <div className="location-map location-map--loading">
                Loading the map…
              </div>
            }
          >
            <LocationMap spot={spot} onMove={movePin} />
          </Suspense>
        )}
        <p className="field-hint" aria-live="polite">
          {status}
        </p>
        <input
          type="hidden"
          name="latitude"
          value={spot ? spot.lat.toFixed(6) : ""}
        />
        <input
          type="hidden"
          name="longitude"
          value={spot ? spot.lng.toFixed(6) : ""}
        />
      </div>

      <div className={`field${errors.region ? " field--error" : ""}`}>
        <label htmlFor="f-region">Governorate</label>
        <select
          id="f-region"
          name="region"
          value={governorate}
          autoComplete="address-level1"
          aria-invalid={Boolean(errors.region)}
          aria-describedby={errors.region ? "f-region-error" : undefined}
          onChange={(event) => {
            setGovernorate(event.target.value);
            setCity("");
          }}
        >
          <option value="" disabled>
            Choose…
          </option>
          {GOVERNORATE_NAMES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <Problem id="f-region-error" text={errors.region} />
      </div>

      <div className={`field${errors.city ? " field--error" : ""}`}>
        <label htmlFor="f-city">City or area</label>
        <select
          id="f-city"
          name={city === SOMEWHERE_ELSE ? "citySelect" : "city"}
          value={city}
          disabled={!governorate}
          autoComplete="address-level2"
          aria-invalid={Boolean(errors.city) && city !== SOMEWHERE_ELSE}
          aria-describedby={errors.city ? "f-city-error" : undefined}
          onChange={(event) => setCity(event.target.value)}
        >
          <option value="" disabled>
            {governorate ? "Choose…" : "Choose the governorate first"}
          </option>
          {cities.map((name) => (
            <option key={name}>{name}</option>
          ))}
          <option value={SOMEWHERE_ELSE}>Somewhere else…</option>
        </select>
        {city === SOMEWHERE_ELSE && (
          <input
            className="field-follow"
            name="city"
            aria-label="Your city or area"
            placeholder="Type your city or area"
            value={otherCity}
            onChange={(event) => setOtherCity(event.target.value)}
            maxLength={100}
          />
        )}
        <Problem id="f-city-error" text={errors.city} />
      </div>

      <div
        className={`field field-wide${errors.address ? " field--error" : ""}`}
      >
        <label htmlFor="f-address">Street and building number</label>
        <input
          id="f-address"
          name="address"
          value={street}
          onChange={(event) => {
            streetTouched.current = true;
            setStreet(event.target.value);
          }}
          autoComplete="address-line1"
          placeholder="e.g. 12 El Tahrir Street"
          maxLength={200}
          aria-invalid={Boolean(errors.address)}
          aria-describedby={errors.address ? "f-address-error" : undefined}
        />
        <Problem id="f-address-error" text={errors.address} />
      </div>

      <div className="field">
        <label htmlFor="f-address2">
          Floor and flat<span className="field-optional"> (optional)</span>
        </label>
        <input
          id="f-address2"
          name="address2"
          defaultValue={saved?.line2}
          autoComplete="address-line2"
          placeholder="e.g. 3rd floor, flat 7"
          maxLength={200}
        />
      </div>

      <div className={`field${errors.postcode ? " field--error" : ""}`}>
        <label htmlFor="f-postcode">
          Postcode<span className="field-optional"> (optional)</span>
        </label>
        <input
          id="f-postcode"
          name="postcode"
          value={postcode}
          onChange={(event) =>
            setPostcode(event.target.value.replace(/\D/g, "").slice(0, 5))
          }
          inputMode="numeric"
          autoComplete="postal-code"
          aria-invalid={Boolean(errors.postcode)}
          aria-describedby={errors.postcode ? "f-postcode-error" : undefined}
        />
        <Problem id="f-postcode-error" text={errors.postcode} />
      </div>
    </>
  );
}
