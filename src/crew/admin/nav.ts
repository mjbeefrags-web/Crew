import type { IconName } from "./icons";

export type Place = {
  to: string;
  name: string;
  /** For the phone bar, where the full name doesn't fit. */
  short?: string;
  icon: IconName;
  /** Any one of these opens it. None means everyone in the crew. */
  needs?: readonly string[];
  /** Other words people look for it by. */
  also: string;
};

export const GROUPS: readonly { name?: string; places: readonly Place[] }[] = [
  {
    places: [
      {
        to: "/admin",
        name: "Command center",
        short: "Home",
        icon: "command",
        also: "home overview dashboard today",
      },
    ],
  },
  {
    name: "Selling",
    places: [
      {
        to: "/admin/orders",
        name: "Orders",
        icon: "orders",
        needs: ["orders.view"],
        also: "sales export csv cancel",
      },
      {
        to: "/admin/shipping",
        name: "Shipping",
        icon: "shipping",
        needs: ["orders.view"],
        also: "bosta courier delivery tracking cash",
      },
      {
        to: "/admin/inbox",
        name: "Inbox",
        icon: "inbox",
        needs: ["customers.view"],
        also: "messages contact support",
      },
    ],
  },
  {
    name: "The shop",
    places: [
      {
        to: "/admin/products",
        name: "Products",
        icon: "products",
        needs: ["products.view"],
        also: "pieces hoodies price drops",
      },
      {
        to: "/admin/inventory",
        name: "Inventory",
        icon: "inventory",
        needs: ["inventory.view"],
        also: "stock sizes sold out",
      },
      {
        to: "/admin/storefront",
        name: "Storefront",
        icon: "storefront",
        needs: ["products.view"],
        also: "featured collections categories website",
      },
    ],
  },
  {
    name: "Insight",
    places: [
      {
        to: "/admin/customers",
        name: "Customers",
        icon: "customers",
        needs: ["customers.view"],
        also: "people accounts newsletter",
      },
      {
        to: "/admin/analytics",
        name: "Analytics",
        icon: "analytics",
        needs: ["analytics.view"],
        also: "revenue demand drops model charts",
      },
    ],
  },
  {
    name: "Console",
    places: [
      {
        to: "/admin/settings",
        name: "Settings",
        icon: "settings",
        needs: ["roles.manage", "audit.view", "ops.view"],
        also: "team roles activity audit log system status",
      },
    ],
  },
];

export const PLACES = GROUPS.flatMap((group) => group.places);

export const opens = (place: Place, can: (permission: string) => boolean) =>
  !place.needs || place.needs.some(can);

/** The place a path belongs to. The home path only matches itself. */
export const placeAt = (pathname: string): Place | undefined => {
  const path = pathname.replace(/\/+$/, "");
  return PLACES.find((place) =>
    place.to === "/admin"
      ? path === "/admin"
      : path === place.to || path.startsWith(`${place.to}/`),
  );
};
