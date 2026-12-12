import { OrderProgress } from "../ui/OrderProgress";
import { Receipt } from "../ui/Receipt";
import { EmptyHole } from "../ui/EmptyHole";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { commerceService } from "../../app/services";
import { API_MODE } from "../../config/runtime";
import type { DemoOrder, OrderLine } from "../../domain/commerce";
import { useSeo } from "../../lib/useSeo";
import { apiAuthService } from "../../services/apiAuthService";
import { apiCommerceService } from "../../services/apiCommerceService";
import { useAuthStore } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import { productTitle } from "../data/editorial";
import { useAllProducts } from "../lib/catalog";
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
import { CartLines, Totals, useCartView } from "../shell/CartLines";
import { Steps } from "../ui/Steps";
import "../styles/commerce.css";

export function CartPage() {
  const { lines, summary } = useCartView();
  useSeo({
    title: "Cart — CREW",
    description: "Your CREW cart.",
    path: "/cart",
  });
  const toFree = FREE_STANDARD_FROM_MINOR - summary.subtotalMinor;
  return (
    <div className="page page--narrow-head">
      <header className="page-head page-head--steps">
        <h1>Cart</h1>
        {lines.length > 0 && <Steps current="cart" />}
      </header>
      {lines.length === 0 ? (
        <div className="cart-empty">
          <div className="state">
            <EmptyHole />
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

export function CheckoutPage() {
  const navigate = useNavigate();
  const { lines, summary, loading } = useCartView();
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
  const [phone, setPhone] = useState("");
  const phoneValue =
    phone || formatMobileInput(egyptianMobile(savedPhone) ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  useSeo({
    title: "Checkout — CREW",
    description: "Checkout.",
    path: "/checkout",
  });

  const onBlur = (event: React.FocusEvent<HTMLFormElement>) => {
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
      try {
        window.sessionStorage.setItem(
          `crewww-order-${order.id}`,
          JSON.stringify(order),
        );
      } catch {
        /* route state still carries the order */
      }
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
      clearCart();
      navigate(`/order/${order.id}`, { state: { order } });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your order could not be placed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (lines.length === 0 && !busy)
    return (
      <div className="page">
        <div className="state state--page">
          <EmptyHole />
          <h1>Nothing to check out</h1>
          <p>Your cart is empty.</p>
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
              <strong>
                {formatMinor(
                  summary.subtotalMinor +
                    deliveryMinor(summary.subtotalMinor, method),
                  summary.currency,
                )}
              </strong>
            </summary>
            <CartLines editable={false} />
            <Totals method={method} />
          </details>
          <fieldset className="block">
            <legend>Contact</legend>
            <div className="field-grid">
              <Field
                name="firstName"
                label="First name"
                autoComplete="given-name"
                defaultValue={user?.first_name}
                error={errors.firstName}
                required
              />
              <Field
                name="lastName"
                label="Last name"
                autoComplete="family-name"
                defaultValue={user?.last_name}
                error={errors.lastName}
                required
              />
              <Field
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                defaultValue={user?.email}
                error={errors.email}
                required
              />
              <Field
                name="phone"
                label="Mobile number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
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
            <legend>Delivery address</legend>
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
          <Totals method={method} />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="btn btn--dark btn--wide"
            type="submit"
            disabled={busy || loading}
          >
            {busy ? "Placing order…" : "Place order"}
          </button>
          <p className="summary-note">
            By placing the order you agree to pay{" "}
            {formatMinor(
              summary.subtotalMinor +
                deliveryMinor(summary.subtotalMinor, method),
              summary.currency,
            )}{" "}
            in cash on delivery.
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

export function OrderPage() {
  const { orderId = "" } = useParams();
  const location = useLocation();
  const routeOrder = (location.state as { order?: DemoOrder } | null)?.order;
  const cached =
    routeOrder?.id === orderId
      ? routeOrder
      : typeof window === "undefined"
        ? null
        : readCachedOrder(orderId);
  const query = useQuery({
    queryKey: ["crew", "order", orderId],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.getOrder(orderId)
        : commerceService.getDemoOrder(orderId),
    enabled: !cached && Boolean(orderId),
    retry: false,
    // While it is on its way, check for courier updates every minute.
    refetchInterval: (state) =>
      API_MODE &&
      state.state.data?.serverStatus &&
      !["delivered", "cancelled"].includes(state.state.data.serverStatus)
        ? 60_000
        : false,
  });
  const order = cached ?? query.data ?? null;
  const heading = useRef<HTMLHeadingElement | null>(null);
  const lineName = useLineName();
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
    title: "Order placed — CREW",
    description: "Your CREW order.",
    path: `/order/${orderId}`,
  });
  useEffect(() => heading.current?.focus(), [order]);

  if (!order)
    return (
      <div className="page">
        <div
          className="state state--page"
          role={query.isError ? "alert" : "status"}
        >
          <h1>
            {query.isPending && !query.isError
              ? "Finding your order"
              : "We couldn’t find that order"}
          </h1>
          {!query.isPending && (
            <>
              <p>
                Open the confirmation from the same browser, or contact us with
                your order reference.
              </p>
              <Link className="btn btn--light" to="/contact">
                Contact us
              </Link>
            </>
          )}
        </div>
      </div>
    );

  return (
    <div className="page order">
      <header className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          Thank you. Your order is placed.
        </h1>
        <Steps current="placed" />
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
        <h2 id="order-next-title">What happens next</h2>
        <OrderProgress status={order.serverStatus} />
        {order.courierTracking && (
          <p className="order-courier">
            With Bosta. Tracking number <strong>{order.courierTracking}</strong>
          </p>
        )}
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
      </section>
      <div className="cart-layout">
        <Receipt order={order} lineName={lineName} />
        <section className="summary paper-panel">
          <h2>Payment on delivery</h2>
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
              <dt>To pay in cash</dt>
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
    </div>
  );
}
