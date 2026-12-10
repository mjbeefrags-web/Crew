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
  EXPRESS_MINOR,
  FREE_STANDARD_FROM_MINOR,
  STANDARD_MINOR,
  type DeliveryMethod,
} from "../lib/delivery";
import { formatMinor, formatPrice } from "../lib/money";
import { isPlausiblePhone } from "../lib/phone";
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
              Express delivery can be chosen at checkout. You pay in cash on
              delivery.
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
    "firstName" | "lastName" | "email" | "phone" | "address" | "city",
    string
  >
>;
const REQUIRED: Record<keyof Errors, string> = {
  firstName: "Enter your first name.",
  lastName: "Enter your last name.",
  email: "Enter your email address.",
  phone: "Enter a phone number for the courier.",
  address: "Enter the street address.",
  city: "Enter the city.",
};

function validate(data: FormData): Errors {
  const errors: Errors = {};
  for (const key of Object.keys(REQUIRED) as (keyof Errors)[])
    if (!String(data.get(key) ?? "").trim()) errors[key] = REQUIRED[key];
  const email = String(data.get("email") ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = "Enter an email address like name@example.com.";
  const phone = String(data.get("phone") ?? "").trim();
  if (phone && !isPlausiblePhone(phone))
    errors.phone =
      "Enter a phone number of 8 to 15 digits, like 0100 123 4567.";
  return errors;
}

function Field({
  name,
  label,
  error,
  hint,
  optional,
  className,
  ...input
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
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
      <input
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={described || undefined}
        {...input}
      />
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
  const [method, setMethod] = useState<DeliveryMethod>("standard");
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
    if (!(target.name in REQUIRED) || !formRef.current) return;
    const next = validate(new FormData(formRef.current));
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
    const found = validate(data);
    setErrors(found);
    const first = Object.keys(found)[0];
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
    try {
      const order = API_MODE
        ? await apiCommerceService.checkout(
            lines,
            {
              first_name: value("firstName"),
              last_name: value("lastName"),
              email: value("email"),
              phone: value("phone"),
              address_line1: value("address"),
              address_line2: value("address2") || undefined,
              city: value("city"),
              region: value("region") || undefined,
              postal_code: value("postcode") || undefined,
              country_code: "EG",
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
            phone: value("phone"),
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
                key={savedPhone || "phone"}
                name="phone"
                label="Phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                defaultValue={savedPhone}
                hint="The courier calls this number before delivery."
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
              <Field
                name="address"
                label="Street address"
                defaultValue={chosen?.line1}
                autoComplete="address-line1"
                error={errors.address}
                required
              />
              <Field
                name="address2"
                label="Apartment, floor, building"
                defaultValue={chosen?.line2}
                autoComplete="address-line2"
                optional
              />
              <Field
                name="city"
                label="City"
                defaultValue={chosen?.city}
                autoComplete="address-level2"
                error={errors.city}
                required
              />
              <Field
                name="region"
                label="Governorate"
                defaultValue={chosen?.region}
                autoComplete="address-level1"
                optional
              />
              <Field
                name="postcode"
                label="Postcode"
                defaultValue={chosen?.postal_code}
                autoComplete="postal-code"
                optional
              />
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
            <legend>Delivery method</legend>
            <label className="choice">
              <input
                type="radio"
                name="method"
                checked={method === "standard"}
                onChange={() => setMethod("standard")}
              />
              <span className="choice-body">
                <strong>Standard</strong>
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
            </label>
            <label className="choice">
              <input
                type="radio"
                name="method"
                checked={method === "express"}
                onChange={() => setMethod("express")}
              />
              <span className="choice-body">
                <strong>Express</strong>
                <span>Priority handling</span>
              </span>
              <span className="choice-price">
                {formatMinor(EXPRESS_MINOR, summary.currency)}
              </span>
            </label>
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
