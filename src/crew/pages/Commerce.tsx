import { OrderProgress } from "../ui/OrderProgress";
import { Receipt } from "../ui/Receipt";
import { useWorldsOf } from "../lib/worldsOf";
import { EmptyHole } from "../ui/EmptyHole";
import { WorldDoors } from "../ui/WorldDoors";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { commerceService } from "../../app/services";
import { API_MODE } from "../../config/runtime";
import type { CartLine, DemoOrder, OrderLine } from "../../domain/commerce";
import { useSeo } from "../../lib/useSeo";
import { apiAuthService } from "../../services/apiAuthService";
import { ApiError } from "../../services/apiClient";
import { apiCommerceService } from "../../services/apiCommerceService";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import { editorialFor, productTitle } from "../data/editorial";
import { thingsOf } from "../data/things";
import { catalogKeys, useAllProducts } from "../lib/catalog";
import {
  beginAttempt,
  clearDraft,
  endAttempt,
  readAttempt,
  readDraft,
  samePieces,
  saveDraft,
  settleAttempt,
} from "../lib/checkoutAttempt";
import {
  deliveryMinor,
  FREE_STANDARD_FROM_MINOR,
  STANDARD_MINOR,
} from "../lib/delivery";
import {
  egyptianMobile,
  formatMobileInput,
  GOVERNORATES,
  internationalMobile,
} from "../lib/egypt";
import { formatMinor, formatPrice } from "../lib/money";
import { AddressFields } from "../ui/AddressFields";
import { RestOfTheDrop } from "../shell/CartDrawer";
import { CartLines, Totals, useCartView, type Quote } from "../shell/CartLines";
import { HelpLinks } from "../ui/HelpLinks";
import { HoleBand, type BandPlace } from "../ui/HoleBand";
import { Steps } from "../ui/Steps";
import "../styles/commerce.css";

/** Beside the title, between it and the steps; on a phone, to its right. */
const CART_HOLE: BandPlace = {
  wide: [0.47, 0.35],
  narrow: [0.74, 0.32],
  size: 0.62,
};
/** An empty cart has nothing else to look at. */
const EMPTY_HOLE: BandPlace = {
  wide: [0.5, 0.42],
  narrow: [0.5, 0.45],
  size: 0.9,
};
const EVERYTHING = ["cassette", "eye", "clock", "keyhole", "tv-bars"];

export function CartPage() {
  const { lines, summary, products } = useCartView();
  // What is in the cart is what circles the hole, and what colours it.
  const inCart = lines.flatMap((line) => {
    const slug = products.find(({ id }) => id === line.productId)?.slug;
    return slug ? [slug] : [];
  });
  const tints = [
    ...new Set(inCart.flatMap((slug) => editorialFor(slug)?.tint ?? [])),
  ];
  useSeo({
    title: "Cart — CREW",
    description: "Your CREW cart.",
    path: "/cart",
  });
  const toFree = FREE_STANDARD_FROM_MINOR - summary.subtotalMinor;
  return (
    <div className="page page--narrow-head">
      <HoleBand
        className={
          lines.length === 0 ? "cart-band cart-band--empty" : "cart-band"
        }
        key={lines.length === 0 ? "empty" : "full"}
        place={lines.length === 0 ? EMPTY_HOLE : CART_HOLE}
        things={lines.length === 0 ? EVERYTHING : thingsOf(inCart)}
        shown={5}
        tints={tints}
      >
        <div className="page-head page-head--steps">
          <h1>Cart</h1>
          {lines.length > 0 && <Steps current="cart" />}
        </div>
      </HoleBand>
      {lines.length === 0 ? (
        <div className="cart-empty">
          <div className="state">
            <h2>Your cart is empty</h2>
            <p>Pick a print below, or see every piece in the shop.</p>
            <Link className="btn btn--light" to="/shop">
              Shop the collection
            </Link>
          </div>
          <div className="cart-more">
            <RestOfTheDrop title="The drop" limit={5} level={2} />
          </div>
        </div>
      ) : (
        <div className="cart-layout">
          <section aria-label="Items">
            <CartLines editable />
            <div className="cart-more">
              <RestOfTheDrop level={2} />
            </div>
          </section>
          <section className="summary paper-panel" aria-label="Order summary">
            <h2>Summary</h2>
            <Totals method="standard" />
            <p className="summary-note">
              {toFree > 0
                ? `Standard delivery is free from ${formatMinor(FREE_STANDARD_FROM_MINOR, summary.currency)}.`
                : "Standard delivery is free on this order."}{" "}
              You pay in cash on delivery.
            </p>
            <Link className="btn btn--dark btn--wide" to="/checkout">
              Checkout
            </Link>
            <Link className="link summary-back" to="/shop">
              Continue shopping
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}

type Errors = Partial<
  Record<
    | "firstName"
    | "lastName"
    | "email"
    | "phone"
    | "address"
    | "city"
    | "region"
    | "postcode",
    string
  >
>;
const REQUIRED: Partial<Record<keyof Errors, string>> = {
  firstName: "Enter your first name.",
  lastName: "Enter your last name.",
  email: "Enter your email address.",
  phone: "Enter a mobile number for the courier.",
  address: "Enter the street and building number.",
  city: "Choose your city or area.",
  region: "Choose your governorate.",
};
const FIELD_ORDER: (keyof Errors)[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "region",
  "city",
  "address",
  "postcode",
];
const ADDRESS_FIELDS = new Set(["address", "city", "region", "postcode"]);
// Letters in any language, spaces, hyphens and apostrophes; no digits.
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;

/** The checkout's rules; the API checks the same things again. */
function validate(data: FormData, savedAddress: boolean): Errors {
  const errors: Errors = {};
  const text = (key: string) => String(data.get(key) ?? "").trim();
  for (const key of Object.keys(REQUIRED) as (keyof Errors)[]) {
    if (savedAddress && ADDRESS_FIELDS.has(key)) continue;
    if (!text(key)) errors[key] = REQUIRED[key];
  }
  for (const key of ["firstName", "lastName"] as const)
    if (text(key) && !NAME.test(text(key)))
      errors[key] = "Use letters only, as on your ID.";
  const email = text("email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    errors.email = "Enter an email address like name@example.com.";
  const phone = text("phone");
  if (phone && !egyptianMobile(phone))
    errors.phone =
      "Enter an Egyptian mobile number: 11 digits starting 010, 011, 012 or 015.";
  if (!savedAddress) {
    const address = text("address");
    if (address && (address.length < 5 || !/\p{L}/u.test(address)))
      errors.address = "Add the street name and building number.";
    if (text("region") && !(text("region") in GOVERNORATES))
      errors.region = "Choose your governorate from the list.";
    const postcode = text("postcode");
    if (postcode && !/^\d{5}$/.test(postcode))
      errors.postcode = "Egyptian postcodes have 5 digits.";
  }
  return errors;
}

function Field({
  name,
  label,
  error,
  hint,
  optional,
  className,
  prefix,
  ...input
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  /** Fixed text shown before the input, e.g. the +20 country code. */
  prefix?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `f-${name}`;
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={`field${error ? " field--error" : ""}${className ? ` ${className}` : ""}`}
    >
      <label htmlFor={id}>
        {label}
        {optional && <span className="field-optional"> (optional)</span>}
      </label>
      {prefix ? (
        <span className="field-prefixed">
          <span className="field-prefix" aria-hidden="true">
            {prefix}
          </span>
          <input
            id={id}
            name={name}
            aria-invalid={Boolean(error)}
            aria-describedby={described || undefined}
            {...input}
          />
        </span>
      ) : (
        <input
          id={id}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={described || undefined}
          {...input}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

/** A kept draft in the shape the address fields start from. */
function savedDraft(draft: ReturnType<typeof readDraft>) {
  const number = (value?: string) => {
    const parsed = Number.parseFloat(value ?? "");
    return Number.isFinite(parsed) ? parsed : null;
  };
  return {
    line1: draft.address,
    line2: draft.address2,
    city: draft.city,
    region: draft.region,
    postal_code: draft.postcode,
    latitude: number(draft.latitude),
    longitude: number(draft.longitude),
  };
}

/** The new amounts in a "price_changed" answer. */
function newQuote(error: ApiError): Quote | null {
  const amount = (key: string) => Number(error.detail[key]);
  const quote = {
    subtotalMinor: amount("subtotal_minor"),
    deliveryMinor: amount("delivery_minor"),
    totalMinor: amount("total_minor"),
    currency: String(error.detail.currency ?? ""),
  };
  return Number.isFinite(quote.totalMinor) && quote.currency ? quote : null;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { lines, summary, loading, error: noPrices } = useCartView();
  const clearCart = useCommerceStore((state) => state.clearCart);
  const user = useAuthStore((state) => state.user);
  // Signed-in customers get the phone from their profile.
  const profile = useQuery({
    queryKey: ["customer-profile"],
    queryFn: apiAuthService.getProfile,
    enabled: API_MODE && Boolean(user),
    staleTime: 60_000,
  });
  // Saved delivery addresses: pick one, or type a new one (and keep it).
  const addresses = profile.data?.addresses ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const chosenId =
    picked ??
    profile.data?.default_shipping_address_id ??
    addresses[0]?.id ??
    "new";
  const chosen = addresses.find((address) => address.id === chosenId);
  const [keepAddress, setKeepAddress] = useState(true);
  const savedPhone = chosen?.phone || profile.data?.phone || "";
  // One way to deliver: standard (express was retired).
  const method = "standard" as const;
  // What this tab typed before a reload or a lost connection.
  const [draft] = useState(readDraft);
  const [phone, setPhone] = useState(() =>
    formatMobileInput(draft.phone ?? ""),
  );
  const phoneValue =
    phone || formatMobileInput(egyptianMobile(savedPhone) ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const keepDraft = useCallback(() => {
    if (formRef.current) saveDraft(formRef.current);
  }, []);
  // Which parts are filled in and right, ticked off as they become so.
  const [ready, setReady] = useState({ contact: false, address: false });
  const checkReady = () => {
    if (!formRef.current) return;
    const wrong = validate(new FormData(formRef.current), chosen !== undefined);
    const bad = Object.keys(wrong) as (keyof Errors)[];
    const contact = bad.every((key) => ADDRESS_FIELDS.has(key));
    const address = !bad.some((key) => ADDRESS_FIELDS.has(key));
    setReady((was) =>
      was.contact === contact && was.address === address
        ? was
        : { contact, address },
    );
  };
  useEffect(checkReady);
  // The price moved since the page loaded: the shop's figures, to agree to.
  const [quote, setQuote] = useState<Quote | null>(null);
  useEffect(() => setQuote(null), [lines]);
  const totalMinor =
    quote?.totalMinor ??
    summary.subtotalMinor + deliveryMinor(summary.subtotalMinor, method);
  const total = formatMinor(totalMinor, quote?.currency ?? summary.currency);

  /** The order exists: remember it here, empty the cart, show it. */
  const finish = useCallback(
    (order: DemoOrder, cart: readonly CartLine[]) => {
      try {
        window.sessionStorage.setItem(
          `crewww-order-${order.id}`,
          JSON.stringify(order),
        );
      } catch {
        /* route state still carries the order */
      }
      endAttempt();
      clearDraft();
      // An earlier try went through and the cart was edited since: those
      // pieces were not ordered, so they stay.
      const kept =
        order.alreadyPlaced === true &&
        cart.length > 0 &&
        !samePieces(order.lines, cart);
      if (!kept) clearCart();
      navigate(`/order/${order.id}`, {
        state: { order, kept, justPlaced: true },
        replace: order.alreadyPlaced === true,
      });
    },
    [clearCart, navigate],
  );

  // A try left and never got its answer (the page was reloaded, or the
  // connection dropped): ask what became of it before anything else.
  const signInKnown = useAuthStore((state) => state.initialized);
  const [checking, setChecking] = useState(
    () => API_MODE && readAttempt()?.unsure === true,
  );
  useEffect(() => {
    if (!checking || !signInKnown) return undefined;
    let alive = true;
    const attempt = readAttempt();
    void (async () => {
      try {
        const order = attempt
          ? await apiCommerceService.findAttempt(attempt.key)
          : null;
        if (!alive) return;
        if (order) return finish(order, useCommerceStore.getState().cartLines);
        settleAttempt();
      } catch {
        /* still unknown: the next try carries the same key */
      }
      if (alive) setChecking(false);
    })();
    return () => {
      alive = false;
    };
  }, [checking, signInKnown, finish]);

  useSeo({
    title: "Checkout — CREW",
    description: "Checkout.",
    path: "/checkout",
  });

  const onBlur = (event: React.FocusEvent<HTMLFormElement>) => {
    keepDraft();
    const target = event.target as EventTarget as HTMLInputElement;
    if (
      !(target.name in REQUIRED || target.name === "postcode") ||
      !formRef.current
    )
      return;
    const next = validate(new FormData(formRef.current), chosen !== undefined);
    setErrors((current) => ({
      ...current,
      [target.name]: next[target.name as keyof Errors],
    }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const found = validate(data, chosen !== undefined);
    setErrors(found);
    // Focus the first problem in the order the form shows them.
    const first = FIELD_ORDER.find((key) => found[key]);
    if (first) {
      setError("Check the highlighted fields.");
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (noPrices) {
      setError(
        "We couldn’t load the current prices. Check your connection and reload the page. Your details are kept.",
      );
      return;
    }
    if (summary.missing > 0) {
      setError(
        "One piece in your cart is no longer available. Remove it to continue.",
      );
      return;
    }
    setBusy(true);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const delivery = deliveryMinor(summary.subtotalMinor, method);
    const mobile = internationalMobile(egyptianMobile(value("phone"))!);
    const latitude = Number.parseFloat(value("latitude"));
    const longitude = Number.parseFloat(value("longitude"));
    const pinned = Number.isFinite(latitude) && Number.isFinite(longitude);
    try {
      const order = API_MODE
        ? await apiCommerceService.checkout(
            lines,
            {
              first_name: value("firstName"),
              last_name: value("lastName"),
              email: value("email"),
              phone: mobile,
              address_line1: chosen?.line1 ?? value("address"),
              address_line2:
                (chosen ? chosen.line2 : value("address2")) || undefined,
              city: chosen?.city ?? value("city"),
              region: (chosen ? chosen.region : value("region")) || undefined,
              postal_code:
                (chosen ? chosen.postal_code : value("postcode")) || undefined,
              country_code: "EG",
              ...(pinned && !chosen ? { latitude, longitude } : {}),
            },
            method,
            "cash-on-delivery",
            beginAttempt(),
            totalMinor,
          )
        : await commerceService.createDemoOrder({
            email: value("email"),
            lines: [...lines],
            subtotal: summary.subtotalMinor / 100,
            delivery: delivery / 100,
            discount: 0,
            total: (summary.subtotalMinor + delivery) / 100,
            currency: summary.currency,
            paymentMethod: "cash-on-delivery",
          });
      // Signed in with a new address: keep it for next time (never blocks).
      if (API_MODE && user && !chosen && keepAddress)
        void apiAuthService
          .createAddress({
            label: addresses.length === 0 ? "Home" : "Address",
            full_name: `${value("firstName")} ${value("lastName")}`.trim(),
            phone: mobile,
            line1: value("address"),
            line2: value("address2"),
            city: value("city"),
            region: value("region"),
            postal_code: value("postcode"),
            country_code: "EG",
            is_default_shipping: addresses.length === 0,
            is_default_billing: false,
          })
          .catch(() => undefined);
      finish(order, lines);
    } catch (cause) {
      if (
        !(cause instanceof ApiError) ||
        cause.status === 0 ||
        cause.status >= 500
      ) {
        setError(
          "We lost the connection before the shop answered. Your details are kept. Press Place order again: if the first try went through, you’ll get that same order, not a second one.",
        );
        return;
      }
      if (cause.code === "idempotency_conflict") {
        // Signed in or out between two tries: the order may be on the other side.
        endAttempt();
        setError(
          "An earlier try may already have gone through. Look for it under Find my order or in your account before ordering again.",
        );
        return;
      }
      settleAttempt();
      const changed = cause.code === "price_changed" ? newQuote(cause) : null;
      if (changed) {
        setQuote(changed);
        setError(
          `The price changed while you were checking out. The total was ${total} and is now ${formatMinor(changed.totalMinor, changed.currency)}. Nothing has been ordered yet.`,
        );
        void client.invalidateQueries({ queryKey: catalogKeys.all });
        return;
      }
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  if (lines.length === 0 && !busy)
    return (
      <div className="page">
        <div className="state state--page">
          <EmptyHole
            things={["hourglass", "loading", "calendar", "clock", "todo"]}
          />
          <h1>{checking ? "Checking your order" : "Nothing to check out"}</h1>
          <p role="status">
            {checking
              ? "Your last try lost its connection. We’re asking the shop if it went through."
              : "Your cart is empty."}
          </p>
          <Link className="btn btn--light" to="/shop">
            Shop the collection
          </Link>
        </div>
      </div>
    );

  return (
    <div className="page">
      <header className="page-head page-head--steps">
        <div>
          <h1>Checkout</h1>
          <p>
            Guest checkout. Cash on delivery in Egypt.{" "}
            <Link to="/cart">Back to cart</Link>
          </p>
        </div>
        <Steps current="details" />
      </header>
      <form
        className="checkout"
        ref={formRef}
        onSubmit={(event) => void submit(event)}
        onBlur={onBlur}
        onInput={() => {
          keepDraft();
          checkReady();
        }}
        noValidate
      >
        <div className="checkout-main">
          {/* Phones: the total up front, the lines one tap away. */}
          <details className="checkout-peek">
            <summary>
              <span>
                Order summary{" "}
                <span className="checkout-peek-count">
                  {summary.count} {summary.count === 1 ? "piece" : "pieces"}
                </span>
              </span>
              <strong>{total}</strong>
            </summary>
            <CartLines editable={false} />
            <Totals method={method} quote={quote} />
          </details>
          <fieldset className="block">
            <legend data-ready={ready.contact ? "" : undefined}>Contact</legend>
            <div className="field-grid">
              <Field
                name="firstName"
                label="First name"
                autoComplete="given-name"
                defaultValue={draft.firstName ?? user?.first_name}
                error={errors.firstName}
                required
              />
              <Field
                name="lastName"
                label="Last name"
                autoComplete="family-name"
                defaultValue={draft.lastName ?? user?.last_name}
                error={errors.lastName}
                required
              />
              <Field
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                defaultValue={draft.email ?? user?.email}
                error={errors.email}
                required
              />
              <Field
                name="phone"
                label="Mobile number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                prefix="+20"
                placeholder="010 1234 5678"
                value={phoneValue}
                onChange={(event) =>
                  setPhone(formatMobileInput(event.target.value))
                }
                hint="An Egyptian mobile. The courier calls it before delivery."
                error={errors.phone}
                required
              />
            </div>
          </fieldset>
          <fieldset className="block">
            <legend data-ready={ready.address ? "" : undefined}>
              Delivery address
            </legend>
            {addresses.length > 0 && (
              <div className="saved-addresses">
                {addresses.map((address) => (
                  <label className="choice" key={address.id}>
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={chosenId === address.id}
                      onChange={() => setPicked(address.id)}
                    />
                    <span className="choice-body">
                      <strong>{address.label || "Saved address"}</strong>
                      <span>
                        {[address.line1, address.line2, address.city]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </span>
                  </label>
                ))}
                <label className="choice">
                  <input
                    type="radio"
                    name="savedAddress"
                    checked={chosenId === "new"}
                    onChange={() => setPicked("new")}
                  />
                  <span className="choice-body">
                    <strong>A new address</strong>
                  </span>
                </label>
              </div>
            )}
            <div
              className="field-grid"
              key={chosen?.id ?? "new"}
              hidden={chosen !== undefined}
            >
              {chosen === undefined && (
                <AddressFields
                  saved={savedDraft(draft)}
                  onEdit={keepDraft}
                  errors={{
                    address: errors.address,
                    city: errors.city,
                    region: errors.region,
                    postcode: errors.postcode,
                  }}
                />
              )}
              <div className="field">
                <span className="field-label">Country</span>
                <p className="field-static">Egypt</p>
              </div>
              {API_MODE && user && (
                <label className="check field-wide">
                  <input
                    type="checkbox"
                    checked={keepAddress}
                    onChange={(event) => setKeepAddress(event.target.checked)}
                  />
                  <span>Save this address to my account</span>
                </label>
              )}
            </div>
          </fieldset>
          <fieldset className="block">
            <legend>Delivery</legend>
            <div className="choice choice--static">
              <span className="choice-body">
                <strong>Standard delivery</strong>
                <span>
                  {formatMinor(STANDARD_MINOR, summary.currency)}, free from{" "}
                  {formatMinor(FREE_STANDARD_FROM_MINOR, summary.currency)}
                </span>
              </span>
              <span className="choice-price">
                {deliveryMinor(summary.subtotalMinor, "standard") === 0
                  ? "Free"
                  : formatMinor(STANDARD_MINOR, summary.currency)}
              </span>
            </div>
          </fieldset>
          <fieldset className="block">
            <legend>Payment</legend>
            <label className="choice">
              <input type="radio" name="payment" checked readOnly />
              <span className="choice-body">
                <strong>Cash on delivery</strong>
                <span>
                  Pay the courier in cash when your order arrives. No card
                  needed.
                </span>
              </span>
            </label>
          </fieldset>
        </div>
        <section className="summary paper-panel" aria-label="Order summary">
          <h2>Your order</h2>
          <CartLines editable={false} />
          <Totals method={method} quote={quote} />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="btn btn--dark btn--wide"
            type="submit"
            disabled={busy || loading || checking}
          >
            {busy
              ? "Placing order…"
              : checking
                ? "Checking your last try…"
                : quote
                  ? `Place order for ${total}`
                  : "Place order"}
          </button>
          <p className="summary-note">
            By placing the order you agree to pay {total} in cash on delivery.
          </p>
        </section>
      </form>
    </div>
  );
}

/** Display name for an order line: the API's name, else the catalogue's. */
export function useLineName() {
  const products = useAllProducts();
  return (line: OrderLine) => {
    const name =
      line.name ??
      products.data?.find((item) => item.id === line.productId)?.name;
    return name ? productTitle(name) : "CREW piece";
  };
}

function readCachedOrder(orderId: string): DemoOrder | null {
  try {
    const value = window.sessionStorage.getItem(`crewww-order-${orderId}`);
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    if (
      parsed &&
      typeof parsed === "object" &&
      "id" in parsed &&
      "lines" in parsed &&
      "total" in parsed
    )
      return parsed as DemoOrder;
  } catch {
    /* ignore unreadable storage */
  }
  return null;
}

/** Reference and phone: opens an order on any device, without an account. */
function FindOrder({ reference = "" }: { reference?: string }) {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ reference?: string; phone?: string }>(
    {},
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const given = String(new FormData(form).get("reference") ?? "").trim();
    const mobile = egyptianMobile(phone);
    const found = {
      reference:
        given.replace(/[^0-9a-f]/gi, "").length >= 8
          ? undefined
          : "Enter the 8 letters and numbers of your order reference.",
      phone: mobile
        ? undefined
        : "Enter the Egyptian mobile number you ordered with.",
    };
    setErrors(found);
    setError("");
    const first = found.reference ? "reference" : found.phone ? "phone" : "";
    if (first || !mobile) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (!API_MODE) {
      setError("Order lookup needs the store connection, which is off here.");
      return;
    }
    setBusy(true);
    try {
      const order = await apiCommerceService.findOrder(
        given,
        internationalMobile(mobile),
      );
      if (order) navigate(`/order/${order.id}#key=${order.key}`);
      else
        setError(
          "We couldn’t find an order with that reference and phone number. Check both and try again.",
        );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="block find-order"
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <div className="field-grid">
        <Field
          name="reference"
          label="Order reference"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="e.g. 0A1B2C3D"
          defaultValue={reference}
          maxLength={40}
          error={errors.reference}
          required
        />
        <Field
          name="phone"
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          prefix="+20"
          placeholder="010 1234 5678"
          value={phone}
          onChange={(event) => setPhone(formatMobileInput(event.target.value))}
          error={errors.phone}
          required
        />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn--dark" type="submit" disabled={busy}>
        {busy ? "Looking…" : "Find my order"}
      </button>
    </form>
  );
}

export function FindOrderPage() {
  useSeo({
    title: "Find my order — CREW",
    description: "See where your CREW order is.",
    path: "/find-order",
  });
  return (
    <div className="page">
      <header className="page-head">
        <h1>Find my order</h1>
        <p>
          Enter your order reference and the mobile number you ordered with.
        </p>
      </header>
      <div className="help-split">
        <FindOrder />
        <HelpLinks />
      </div>
    </div>
  );
}

/** The page's title says where the order is, not where it was. */
const ORDER_HEADING: Record<string, string> = {
  processing: "Your order is confirmed.",
  shipped: "Your order is out for delivery.",
  delivered: "Your order was delivered.",
  cancelled: "Your order was cancelled.",
};
const CLOSED = ["delivered", "cancelled"];

type OrderState = { order?: DemoOrder; kept?: boolean; justPlaced?: boolean };

export function OrderPage() {
  const { orderId = "" } = useParams();
  const location = useLocation();
  const route = location.state as OrderState | null;
  // The code from the order's email, after the #: it never reaches a server log.
  const key = new URLSearchParams(location.hash.slice(1)).get("key") ?? "";
  // The copy this browser kept shows at once; the shop's answer replaces it.
  const cached =
    route?.order?.id === orderId
      ? route.order
      : typeof window === "undefined"
        ? null
        : readCachedOrder(orderId);
  // A signed-in customer's order needs their session, restored after a reload.
  const signInKnown = useAuthStore((state) => state.initialized);
  const query = useQuery({
    queryKey: ["crew", "order", orderId, key],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.getOrder(orderId, key)
        : commerceService.getDemoOrder(orderId),
    enabled: Boolean(orderId) && (!API_MODE || signInKnown),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: API_MODE,
    // While it is on its way, check for courier updates every minute.
    refetchInterval: (state) =>
      API_MODE &&
      state.state.data?.serverStatus &&
      !CLOSED.includes(state.state.data.serverStatus)
        ? 60_000
        : false,
  });
  const order = query.data ?? cached ?? null;
  const unchecked = API_MODE && query.isFetched && !query.data;
  const status = order?.serverStatus ?? "";
  const closed = CLOSED.includes(status);
  const title = ORDER_HEADING[status] ?? "Thank you. Your order is placed.";
  const heading = useRef<HTMLHeadingElement | null>(null);
  const lineName = useLineName();
  const ordered = useWorldsOf(order ? [order] : []);
  const signedIn = useAuthStore((state) => Boolean(state.user));
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the full reference stays visible to copy by hand */
    }
  };
  useSeo({
    title: `${order ? title.replace(/\.$/, "") : "Your order"} — CREW`,
    description: "Your CREW order.",
    path: `/order/${orderId}`,
  });
  // Once, when the order first shows: a refresh must not move the reader.
  const shown = order !== null;
  useEffect(() => {
    if (shown) heading.current?.focus();
  }, [orderId, shown]);

  if (!order) {
    if (query.isPending)
      return (
        <div className="page">
          <div className="state state--page" role="status">
            <h1>Finding your order</h1>
          </div>
        </div>
      );
    if (query.isError)
      return (
        <div className="page">
          <div className="state state--page" role="alert">
            <h1>We couldn’t load your order</h1>
            <p>The shop didn’t answer. Your order is safe.</p>
            <button
              type="button"
              className="btn btn--light"
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </div>
        </div>
      );
    return (
      <div className="page">
        <header className="page-head" role="status">
          <h1>We couldn’t open that order here</h1>
          <p>
            Find it with your order reference and the mobile number you ordered
            with.
          </p>
        </header>
        <FindOrder
          reference={
            /^[0-9a-f-]{36}$/i.test(orderId)
              ? orderId.slice(0, 8).toUpperCase()
              : ""
          }
        />
        <p className="find-order-help">
          Still can’t find it?{" "}
          <Link className="link" to="/contact">
            Contact us
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="page order">
      <header className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {!ORDER_HEADING[status] && <Steps current="placed" />}
        {route?.justPlaced && route.order?.alreadyPlaced && (
          <p className="order-note" role="status">
            Your first try had already gone through, so this is that order.
            Nothing was ordered twice.
            {route.kept &&
              " Your cart has changed since then, so we left it as it is."}
          </p>
        )}
        {unchecked && (
          <p className="order-note" role="status">
            This is the copy saved when you ordered. We couldn’t check for
            updates.{" "}
            <button
              type="button"
              className="link"
              onClick={() => void query.refetch()}
            >
              Check again
            </button>
          </p>
        )}
        <div className="order-ref-row">
          <p>
            Order reference{" "}
            <strong className="order-ref">
              {order.id.slice(0, 8).toUpperCase()}
            </strong>
            <span className="order-ref-full">Full reference {order.id}</span>
          </p>
          <button
            type="button"
            className="btn btn--line btn--small"
            onClick={() => void copy()}
          >
            {copied ? "Copied" : "Copy reference"}
          </button>
          <span className="visually-hidden" role="status">
            {copied ? "Order reference copied" : ""}
          </span>
        </div>
      </header>
      <section className="order-next" aria-labelledby="order-next-title">
        <h2 id="order-next-title">
          {closed ? "Where it is" : "What happens next"}
        </h2>
        <OrderProgress status={order.serverStatus} />
        {order.courierTracking && (
          <p className="order-courier">
            With Bosta. Tracking number <strong>{order.courierTracking}</strong>
          </p>
        )}
        {!closed && (
          <ol>
            <li>
              <strong>Keep your reference.</strong> Quote it if you contact us
              about this order.
            </li>
            <li>
              <strong>The courier calls before delivery.</strong>{" "}
              {order.phone
                ? `Keep ${order.phone} close.`
                : "Keep the phone you gave at checkout close."}
            </li>
            <li>
              <strong>
                Pay {formatPrice(order.total, order.currency)} in cash
              </strong>{" "}
              when the order arrives. No card needed.
            </li>
          </ol>
        )}
      </section>
      <div className="cart-layout">
        <Receipt order={order} lineName={lineName} />
        <section className="summary paper-panel">
          <h2>{closed ? "Order total" : "Payment on delivery"}</h2>
          <dl className="totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{formatPrice(order.subtotal, order.currency)}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>
                {order.delivery === 0
                  ? "Free"
                  : formatPrice(order.delivery, order.currency)}
              </dd>
            </div>
            <div className="totals-grand">
              <dt>{closed ? "Total" : "To pay in cash"}</dt>
              <dd>{formatPrice(order.total, order.currency)}</dd>
            </div>
          </dl>
          <p className="summary-note">
            Placed with {order.email}. Keep your order reference; quote it if
            you contact us about this order.
          </p>
          <Link className="btn btn--dark btn--wide" to="/shop">
            Continue shopping
          </Link>
          {signedIn && (
            <Link className="link summary-back" to="/account/orders">
              See your orders
            </Link>
          )}
        </section>
      </div>
      {ordered.length > 0 && status !== "cancelled" && (
        <section className="order-worlds" aria-labelledby="order-worlds-title">
          <h2 id="order-worlds-title">
            {closed ? "Where it comes from" : "While you wait"}
          </h2>
          <p>
            {ordered.length === 1
              ? "Your print is a place. Its door is open."
              : "Your prints are places. Their doors are open."}
          </p>
          <WorldDoors only={ordered} />
        </section>
      )}
    </div>
  );
}
