/**
 * Owner-confirmed facts. Anything set to null is unconfirmed and must not be
 * shown to customers. Update these in one place when the owner confirms them.
 */
export const FACTS = {
  brand: "CREW",
  /** Fabric composition and weight: unconfirmed (owner, 2026-12-07). */
  fabric: null as string | null,
  /** Garment measurements: unconfirmed (owner, 2026-12-07). */
  measurements: null as
    | null
    | readonly {
        size: string;
        chestCm: number;
        lengthCm: number;
        sleeveCm: number;
      }[],
  /** Care instructions: not supplied. */
  care: null as string | null,
  /** Returns window: not supplied. */
  returns: null as string | null,
  /** Public contact details: none supplied. Never invent them. */
  contact: { email: null as string | null, phone: null as string | null },
  /** Payment methods the backend accepts. */
  payment: "Cash on delivery",
  /** Delivery is limited to Egypt by the checkout's country list. */
  deliveryCountry: "Egypt",
} as const;
