import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { catalogService, commerceService } from "../app/services";
import { ProductCard } from "../components/ProductCard";
import { ReceiptMachine } from "../components/ReceiptMachine";
import { useCommerceStore } from "../state/commerceStore";
import { useUiStore } from "../state/uiStore";
import { API_MODE } from "../config/runtime";
import { apiCommerceService } from "../services/apiCommerceService";
import { apiAuthService } from "../services/apiAuthService";
import {
  AddressBookPanel,
  ProfilePanel,
} from "../features/account/ProfilePanels";
import { useAuthStore, type AuthUser } from "../state/authStore";
import { formatCurrency } from "../utils/formatCurrency";
import { isAdminRole } from "../lib/isAdmin";
import { SocialSignIn } from "../features/auth/SocialSignIn";

export function CartPage() {
  const cartLines = useCommerceStore((state) => state.cartLines);
  const setLineQuantity = useCommerceStore((state) => state.setLineQuantity);
  const removeCartLine = useCommerceStore((state) => state.removeCartLine);
  const productsQuery = useQuery({
    queryKey: ["cart-products"],
    queryFn: () => catalogService.listProducts({ pageSize: 48 }),
  });
  const [promotionInput, setPromotionInput] = useState("");
  const [promotionCode, setPromotionCode] = useState("");
  const showNotice = useUiStore((state) => state.showNotice);
  const products = productsQuery.data?.items ?? [];
  const calculatedTotals = commerceService.calculateCartTotals(
    cartLines,
    products,
    API_MODE ? "" : promotionCode,
  );
  const totals = API_MODE
    ? {
        ...calculatedTotals,
        delivery:
          calculatedTotals.subtotal === 0 || calculatedTotals.subtotal >= 100
            ? 0
            : 7,
        discount: 0,
        total:
          calculatedTotals.subtotal +
          (calculatedTotals.subtotal === 0 || calculatedTotals.subtotal >= 100
            ? 0
            : 7),
        promotionAccepted: false,
      }
    : calculatedTotals;

  return (
    <div className="storefront-page cart-page">
      <section className="simple-page-hero">
        <p className="store-eyebrow">CREWWW / YOUR SELECTION</p>
        <h1>
          The <em>cart.</em>
        </h1>
        <p className="page-hero-copy">
          Your selection, gathered in one place. Your order is held for
          confirmation. No payment is taken online.
        </p>
      </section>
      {cartLines.length === 0 ? (
        <section className="empty-commerce-state">
          <img
            className="empty-state-mark"
            src="/media/worlds/bubble-mark.webp"
            alt=""
            width={700}
            height={327}
            loading="lazy"
            aria-hidden="true"
          />
          <span>THE CART IS OPEN</span>
          <h2>
            Something good
            <br />
            <em>will find its way in.</em>
          </h2>
          <p>Your selected pieces will appear here.</p>
          <Link className="primary-store-button" to="/shop">
            CONTINUE EXPLORING ↗
          </Link>
        </section>
      ) : (
        <section className="cart-page-layout">
          <div className="cart-page-lines">
            <div className="cart-page-heading">
              <span>PIECE / OPTIONS</span>
              <span>PRICE / QTY</span>
            </div>
            {cartLines.map((line, index) => {
              const product = products.find(
                (item) => item.id === line.productId,
              );
              if (!product)
                return (
                  <div
                    className="cart-preview-line"
                    key={`${line.productId}-${index}`}
                  >
                    <p>This piece is no longer available.</p>
                    <button type="button" onClick={() => removeCartLine(index)}>
                      REMOVE
                    </button>
                  </div>
                );
              return (
                <article
                  className="cart-preview-line"
                  key={`${line.productId}-${line.size}-${line.color}`}
                >
                  <Link
                    to={`/products/${product.slug}`}
                    className="cart-preview-image"
                  >
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt=""
                        width={800}
                        height={1052}
                        loading="lazy"
                      />
                    ) : (
                      <span>CREWWW</span>
                    )}
                  </Link>
                  <div className="cart-preview-description">
                    <Link to={`/products/${product.slug}`}>{product.name}</Link>
                    <span>
                      {line.color} / {line.size}
                      {line.sku ? ` / SKU ${line.sku}` : ""}
                    </span>
                    {product.isPreviewData && <small>CREWWW ORIGINAL</small>}
                    <button type="button" onClick={() => removeCartLine(index)}>
                      REMOVE PIECE ×
                    </button>
                  </div>
                  <div className="cart-preview-price">
                    <strong>
                      {formatCurrency(
                        (product.salePrice ?? product.price) * line.quantity,
                        product.currency,
                      )}
                    </strong>
                    <div className="cart-quantity-control">
                      <button
                        type="button"
                        aria-label={`Decrease ${product.name} quantity`}
                        onClick={() =>
                          setLineQuantity(index, line.quantity - 1)
                        }
                      >
                        −
                      </button>
                      <span>{line.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${product.name} quantity`}
                        onClick={() =>
                          setLineQuantity(index, line.quantity + 1)
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <aside className="cart-order-summary">
            <p className="store-eyebrow">ORDER / USD</p>
            <h2>At a glance.</h2>
            <div>
              <span>SUBTOTAL</span>
              <strong>
                {formatCurrency(totals.subtotal, totals.currency)}
              </strong>
            </div>
            <div>
              <span>ESTIMATED DELIVERY</span>
              <strong>
                {totals.delivery
                  ? formatCurrency(totals.delivery, totals.currency)
                  : "COMPLIMENTARY DELIVERY"}
              </strong>
            </div>
            {totals.discount > 0 && (
              <div>
                <span>PROMOTION / 10%</span>
                <strong>
                  −{formatCurrency(totals.discount, totals.currency)}
                </strong>
              </div>
            )}
            <p className="cart-shipping-note">
              Delivery is confirmed before dispatch.
            </p>
            <form
              className="promotion-form"
              onSubmit={(event) => {
                event.preventDefault();
                setPromotionCode(promotionInput);
                if (promotionInput.trim())
                  showNotice(
                    promotionInput.trim().toUpperCase() === "CREWWW10"
                      ? "Promotion applied."
                      : "That code is not recognized.",
                  );
              }}
            >
              <label htmlFor="promotion-code">PROMO CODE / TRY CREWWW10</label>
              <div>
                <input
                  id="promotion-code"
                  value={promotionInput}
                  onChange={(event) => setPromotionInput(event.target.value)}
                  placeholder="Enter a code"
                />
                <button type="submit">APPLY</button>
              </div>
              {promotionCode && !totals.promotionAccepted && (
                <small role="alert">This code is not recognized.</small>
              )}
            </form>
            <div className="cart-total">
              <span>TOTAL / ESTIMATE</span>
              <strong>{formatCurrency(totals.total, totals.currency)}</strong>
            </div>
            <Link
              className="primary-store-button checkout-link"
              to="/v2/checkout"
            >
              CONTINUE TO CHECKOUT ↗
            </Link>
            <p className="checkout-disclaimer">
              No payment is taken online. Your order is held for confirmation.
            </p>
            <Link to="/shop" className="text-link">
              KEEP LOOKING ↗
            </Link>
          </aside>
        </section>
      )}
      {cartLines.length > 0 && (
        <section className="cart-recommendations">
          <div className="catalog-route-heading">
            <p className="store-eyebrow">ANOTHER LOOK / RECENT PIECES</p>
            <Link to="/new-arrivals">NEW ARRIVALS ↗</Link>
          </div>
          {products
            .filter(
              (product) =>
                !cartLines.some((line) => line.productId === product.id),
            )
            .slice(0, 4)
            .map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
        </section>
      )}
    </div>
  );
}

export function WishlistPage() {
  const wishlist = useCommerceStore((state) => state.wishlist);
  const productsQuery = useQuery({
    queryKey: ["wishlist-products", wishlist],
    queryFn: () => catalogService.listProducts({ pageSize: 48 }),
  });
  const products =
    productsQuery.data?.items.filter((product) =>
      wishlist.includes(product.id),
    ) ?? [];
  return (
    <div className="storefront-page">
      <section className="simple-page-hero">
        <p className="store-eyebrow">CREWWW / YOUR SAVED PIECES</p>
        <h1>
          The <em>shortlist.</em>
        </h1>
        <p className="page-hero-copy">
          Pieces you want to come back to, stored on this device.
        </p>
      </section>
      {productsQuery.isPending ? (
        <div className="catalog-skeleton" role="status">
          LOADING SAVED PIECES…
        </div>
      ) : products.length ? (
        <section className="wishlist-grid store-product-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      ) : (
        <section className="empty-commerce-state">
          <span>NOTHING SAVED YET</span>
          <h2>
            Keep an eye
            <br />
            <em>on what you like.</em>
          </h2>
          <Link className="primary-store-button" to="/new-arrivals">
            FIND A PIECE ↗
          </Link>
        </section>
      )}
    </div>
  );
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const cartLines = useCommerceStore((state) => state.cartLines);
  const clearCart = useCommerceStore((state) => state.clearCart);
  const productsQuery = useQuery({
    queryKey: ["checkout-products"],
    queryFn: () => catalogService.listProducts({ pageSize: 48 }),
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [delivery, setDelivery] = useState<"standard" | "express">("standard");
  const [paymentMethod, setPaymentMethod] =
    useState<"cash-on-delivery">("cash-on-delivery");
  const products = productsQuery.data?.items ?? [];
  const subtotal = commerceService.calculateCartTotals(
    cartLines,
    products,
  ).subtotal;
  const deliveryCost =
    cartLines.length === 0
      ? 0
      : delivery === "express"
        ? 16
        : subtotal >= 100
          ? 0
          : 8;
  const total = subtotal + deliveryCost;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!cartLines.length) {
      setError("Your cart is empty. Add a piece before continuing.");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const errors: Record<string, string> = {};
    for (const key of [
      "firstName",
      "lastName",
      "email",
      "address",
      "city",
      "country",
    ]) {
      if (!String(data.get(key) ?? "").trim())
        errors[key] = "This field is required.";
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errors.email = "Enter a valid email address.";
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      setError("Check the highlighted fields before placing your order.");
      const first = Object.keys(errors)[0];
      requestAnimationFrame(() =>
        form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(),
      );
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      const shipping = {
        first_name: String(data.get("firstName") ?? "").trim(),
        last_name: String(data.get("lastName") ?? "").trim(),
        email,
        address_line1: String(data.get("address") ?? "").trim(),
        city: String(data.get("city") ?? "").trim(),
        postal_code: String(data.get("postcode") ?? "").trim(),
        country_code: String(data.get("country") ?? "")
          .slice(0, 2)
          .toUpperCase(),
      };
      const record = API_MODE
        ? await apiCommerceService.checkout(
            cartLines,
            shipping,
            delivery,
            paymentMethod,
          )
        : await commerceService.createDemoOrder({
            email,
            lines: [...cartLines],
            subtotal,
            delivery: deliveryCost,
            discount: 0,
            total,
            currency: products[0]?.currency ?? "USD",
            paymentMethod,
          });
      // Keep the confirmed order on the client. The orders read endpoint is
      // not yet available to guest checkouts, so the receipt must not depend
      // on a round trip that can 404 after a successful purchase.
      try {
        window.sessionStorage.setItem(
          `crewww-order-${record.id}`,
          JSON.stringify(record),
        );
      } catch {
        /* session storage is an enhancement; route state still carries it */
      }
      clearCart();
      navigate(`/order-confirmation/${record.id}`, {
        state: { order: record },
      });
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : "Checkout could not be completed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (cartLines.length === 0 && !busy)
    return (
      <div className="storefront-page">
        <section className="simple-page-hero">
          <p className="store-eyebrow">CREWWW / CHECKOUT</p>
          <h1>
            Nothing to <em>check out.</em>
          </h1>
          <p className="page-hero-copy">
            Your cart is empty. Add a piece to continue.
          </p>
          <Link to="/shop" className="primary-store-button">
            RETURN TO THE SHOP ↗
          </Link>
        </section>
      </div>
    );

  return (
    <div className="storefront-page checkout-page">
      <div className="checkout-progress">
        <span>01 / DETAILS</span>
        <i />
        <span>02 / DELIVERY</span>
        <i />
        <span>03 / REVIEW</span>
        <b>{API_MODE ? "NO PAYMENT TAKEN" : "ORDER REVIEW"}</b>
      </div>
      <div className="simple-page-hero checkout-intro">
        <p className="store-eyebrow">CREWWW / SECURE CHECKOUT</p>
        <h1>
          Make it <em>yours.</em>
        </h1>
        <p className="page-hero-copy">
          {API_MODE
            ? "Your order and stock are validated by the local store API. Payment is simulated; nothing is charged or shipped."
            : "Complete the form to place your order. No payment is taken."}
        </p>
      </div>
      <form className="checkout-layout" onSubmit={submit}>
        <div className="checkout-fields">
          <fieldset>
            <legend>01 / YOUR DETAILS</legend>
            <div className="checkout-field-grid">
              <label>
                FIRST NAME
                <input
                  aria-invalid={Boolean(fieldErrors.firstName)}
                  name="firstName"
                  autoComplete="given-name"
                  required
                />
              </label>
              <label>
                LAST NAME
                <input
                  aria-invalid={Boolean(fieldErrors.lastName)}
                  name="lastName"
                  autoComplete="family-name"
                  required
                />
              </label>
              <label className="full-width">
                EMAIL
                <input
                  type="email"
                  aria-invalid={Boolean(fieldErrors.email)}
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label className="full-width">
                PHONE / OPTIONAL
                <input type="tel" name="phone" autoComplete="tel" />
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>02 / DELIVERY ADDRESS</legend>
            <div className="checkout-field-grid">
              <label className="full-width">
                ADDRESS
                <input
                  aria-invalid={Boolean(fieldErrors.address)}
                  name="address"
                  autoComplete="street-address"
                  required
                />
              </label>
              <label>
                CITY / REGION
                <input
                  aria-invalid={Boolean(fieldErrors.city)}
                  name="city"
                  autoComplete="address-level2"
                  required
                />
              </label>
              <label>
                POSTCODE
                <input name="postcode" autoComplete="postal-code" />
              </label>
              <label className="full-width">
                COUNTRY
                <select
                  aria-invalid={Boolean(fieldErrors.country)}
                  name="country"
                  defaultValue="EG"
                  required
                >
                  <option value="EG">Egypt</option>
                </select>
              </label>
            </div>
            <p className="checkout-disclaimer">
              We deliver to every governorate in Egypt. Delivery is confirmed
              before you place the order.
            </p>
          </fieldset>
          <fieldset>
            <legend>03 / DELIVERY OPTION</legend>
            <label className="checkout-choice">
              <input
                type="radio"
                name="delivery"
                checked={delivery === "standard"}
                onChange={() => setDelivery("standard")}
              />
              <span>
                <strong>Standard delivery ? anywhere in Egypt</strong>
                <small>
                  3–5 business days / {subtotal >= 100 ? "complimentary" : "$7"}
                </small>
              </span>
            </label>
            <label className="checkout-choice">
              <input
                type="radio"
                name="delivery"
                checked={delivery === "express"}
                onChange={() => setDelivery("express")}
              />
              <span>
                <strong>Express delivery</strong>
                <small>1–2 business days / $16</small>
              </span>
            </label>
          </fieldset>
          <fieldset>
            <legend>04 / PAYMENT</legend>
            <label className="checkout-choice">
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === "cash-on-delivery"}
                onChange={() => setPaymentMethod("cash-on-delivery")}
              />
              <span>
                <strong>Cash on delivery</strong>
                <small>
                  Pay in cash when your parcel arrives ? anywhere in Egypt. No
                  card details needed.
                </small>
              </span>
            </label>
          </fieldset>
        </div>
        <aside className="checkout-summary">
          <p className="store-eyebrow">
            YOUR ORDER /{" "}
            {cartLines.reduce((sum, line) => sum + line.quantity, 0)} PIECES
          </p>
          <h2>Order summary.</h2>
          {cartLines.map((line) => {
            const product = products.find((item) => item.id === line.productId);
            return product ? (
              <div
                className="checkout-line"
                key={`${line.productId}-${line.size}-${line.color}`}
              >
                <span>
                  {line.quantity} × {product.name}
                  <small>
                    {line.color} / {line.size}
                  </small>
                </span>
                <strong>
                  {formatCurrency(
                    (product.salePrice ?? product.price) * line.quantity,
                    product.currency,
                  )}
                </strong>
              </div>
            ) : null;
          })}
          <div className="checkout-total-line">
            <span>SUBTOTAL</span>
            <strong>
              {formatCurrency(subtotal, products[0]?.currency ?? "USD")}
            </strong>
          </div>
          <div className="checkout-total-line">
            <span>DELIVERY / ESTIMATE</span>
            <strong>
              {deliveryCost
                ? formatCurrency(deliveryCost, products[0]?.currency ?? "USD")
                : "COMPLIMENTARY"}
            </strong>
          </div>
          <div className="checkout-total-line grand-total">
            <span>TOTAL</span>
            <strong>
              {formatCurrency(total, products[0]?.currency ?? "USD")}
            </strong>
          </div>
          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary-store-button"
            type="submit"
            disabled={busy}
          >
            {busy ? "CREATING PREVIEW…" : "PLACE ORDER ↗"}
          </button>
          <p className="checkout-disclaimer">
            Your order is confirmed for cash on delivery. No online payment is
            taken.
          </p>
        </aside>
      </form>
    </div>
  );
}

function readCachedOrder(
  orderId: string,
): import("../domain/commerce").DemoOrder | null {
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
      return parsed as import("../domain/commerce").DemoOrder;
  } catch {
    /* corrupt or unavailable storage is ignored */
  }
  return null;
}

export function OrderConfirmationPage() {
  const { orderId = "" } = useParams();
  const location = useLocation();
  const routeOrder = (
    location.state as { order?: import("../domain/commerce").DemoOrder } | null
  )?.order;
  const cachedOrder =
    routeOrder?.id === orderId ? routeOrder : readCachedOrder(orderId);
  const orderQuery = useQuery({
    queryKey: ["demo-order", orderId],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.getOrder(orderId)
        : commerceService.getDemoOrder(orderId),
    enabled: !cachedOrder,
    retry: false,
  });
  const order = cachedOrder ?? orderQuery.data;
  return (
    <div className="storefront-page order-confirmation-page">
      {order ? (
        <ReceiptMachine order={order} apiMode={API_MODE} />
      ) : orderQuery.isError ? (
        <div className="order-missing-state">
          <p className="store-eyebrow">CREWWW / ORDER LOOKUP</p>
          <h1>We couldn’t find that order.</h1>
          <p>
            Open the confirmation link from the same browser, or contact us with
            your order reference and we’ll locate it.
          </p>
          <Link className="primary-store-button" to="/shop">
            BACK TO THE SHOP ↗
          </Link>
        </div>
      ) : (
        <div className="order-missing-state" role="status" aria-live="polite">
          <p className="store-eyebrow">CREWWW / ORDER LOOKUP</p>
          <h1>Finding your order.</h1>
        </div>
      )}
    </div>
  );
}

export function AuthPage({ mode }: { mode: "login" | "register" | "forgot" }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const title =
    mode === "register"
      ? "Make a little room."
      : mode === "forgot"
        ? "Find your way back."
        : "Welcome back.";
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const email = String(values.get("email") ?? "")
      .trim()
      .toLowerCase();
    if (mode === "forgot") {
      setMessage(
        API_MODE
          ? "Password recovery is not enabled until a verified email delivery service is configured."
          : `Password recovery is not available locally. No email was sent.`,
      );
      return;
    }
    if (API_MODE) {
      setBusy(true);
      try {
        if (mode === "register")
          await apiAuthService.register(
            email,
            String(values.get("password") ?? ""),
            String(values.get("firstName") ?? ""),
            String(values.get("lastName") ?? ""),
          );
        else
          await apiAuthService.login(
            email,
            String(values.get("password") ?? ""),
          );
        try {
          useCommerceStore
            .getState()
            .setRemoteCart(await apiCommerceService.getCart());
        } catch {
          /* Keep the authenticated session; the cart view will retry. */
        }
        try {
          useCommerceStore
            .getState()
            .setRemoteWishlist(await apiCommerceService.getWishlist());
        } catch {
          /* A new account may not have a wishlist yet. */
        }
        navigate("/account");
      } catch (authError) {
        setMessage(
          authError instanceof Error
            ? authError.message
            : "Account request failed.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      window.localStorage.setItem(
        "crewww-demo-session",
        JSON.stringify({ email, previewOnly: true }),
      );
    } catch {
      /* in-memory navigation still works */
    }
    setMessage("Account saved in this browser. No online account was created.");
    navigate("/account");
  };
  return (
    <div className="storefront-page auth-page">
      <section className="auth-panel">
        <p className="store-eyebrow">CREWWW / YOUR ACCOUNT</p>
        <h1>
          {title.split(" ").slice(0, -1).join(" ")}{" "}
          <em>{title.split(" ").at(-1)}</em>
        </h1>
        <p>
          {API_MODE
            ? "Local API accounts use hashed passwords and revocable sessions. Email verification is not configured."
            : "Account actions are local in this build; no verified identity service is connected."}
        </p>
        <form onSubmit={(event) => void onSubmit(event)}>
          {mode === "register" && (
            <>
              <label>
                FIRST NAME
                <input
                  type="text"
                  name="firstName"
                  autoComplete="given-name"
                  required
                />
              </label>
              <label>
                LAST NAME
                <input
                  type="text"
                  name="lastName"
                  autoComplete="family-name"
                  required
                />
              </label>
            </>
          )}
          <label>
            EMAIL
            <input type="email" name="email" autoComplete="email" required />
          </label>
          {mode !== "forgot" && (
            <label>
              PASSWORD
              <input
                type="password"
                name="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                minLength={API_MODE ? 12 : 8}
                required
              />
            </label>
          )}
          {message && (
            <p role="status" className="form-message">
              {message}
            </p>
          )}
          <button
            className="primary-store-button"
            type="submit"
            disabled={busy}
          >
            {busy
              ? "WORKING…"
              : mode === "register"
                ? API_MODE
                  ? "CREATE ACCOUNT"
                  : "CREATE ACCOUNT"
                : mode === "forgot"
                  ? "REQUEST RECOVERY"
                  : API_MODE
                    ? "SIGN IN"
                    : "SIGN IN"}{" "}
            ↗
          </button>
        </form>
        <div className="auth-links">
          {mode !== "login" && <Link to="/login">Sign in</Link>}
          {mode !== "register" && <Link to="/register">Create account</Link>}
          {mode !== "forgot" && (
            <Link to="/forgot-password">Forgot password?</Link>
          )}
        </div>
        {mode !== "forgot" && <SocialSignIn />}
      </section>
    </div>
  );
}

export function AccountPage({
  section = "overview",
}: {
  section?: "overview" | "profile" | "addresses" | "orders" | "order-detail";
}) {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(
        window.localStorage.getItem("crewww-demo-session") ?? "null",
      ) as { email?: string } | null;
    } catch {
      return null;
    }
  });
  const authUser = useAuthStore((state) => state.user);
  const currentEmail = API_MODE ? authUser?.email : session?.email;
  const ordersQuery = useQuery({
    queryKey: ["account-orders"],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.listOrders()
        : commerceService.listDemoOrders(),
    enabled:
      Boolean(currentEmail) &&
      (section === "orders" ||
        section === "overview" ||
        section === "order-detail"),
  });
  const { orderId = "" } = useParams();
  const orderQuery = useQuery({
    queryKey: ["account-order", orderId],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.getOrder(orderId)
        : commerceService.getDemoOrder(orderId),
    enabled:
      section === "order-detail" && Boolean(orderId) && Boolean(currentEmail),
  });
  if (!currentEmail)
    return (
      <div className="storefront-page account-page">
        <section className="simple-page-hero">
          <p className="store-eyebrow">CREWWW / ACCOUNT</p>
          <h1>
            Your place
            <br />
            <em>in the crew.</em>
          </h1>
          <p className="page-hero-copy">
            Sign in to view your profile and order history.
          </p>
          <Link className="primary-store-button" to="/login">
            SIGN IN ↗
          </Link>
        </section>
        <div className="account-auth-links">
          <Link to="/register">CREATE ACCOUNT</Link>
        </div>
      </div>
    );

  const signOut = () => {
    if (API_MODE) {
      void apiAuthService.logout();
      useAuthStore.getState().clearSession();
      useCommerceStore.getState().setRemoteWishlist([]);
      useCommerceStore.getState().setRemoteCart([]);
    } else {
      window.localStorage.removeItem("crewww-demo-session");
      setSession(null);
    }
  };
  const profileContent =
    section === "profile" && API_MODE ? (
      <ProfilePanel />
    ) : section === "addresses" && API_MODE ? (
      <AddressBookPanel />
    ) : section === "profile" ? (
      <section className="account-card">
        <p className="store-eyebrow">PROFILE / LOCAL ONLY</p>
        <h2>Your details.</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            useUiStore.getState().showNotice("Profile saved in this browser.");
          }}
        >
          <label>
            EMAIL
            <input type="email" defaultValue={currentEmail} />
          </label>
          <label>
            DISPLAY NAME
            <input placeholder="Add a display name" />
          </label>
          <button className="primary-store-button">SAVE PROFILE</button>
        </form>
      </section>
    ) : section === "addresses" ? (
      <section className="account-card">
        <p className="store-eyebrow">ADDRESS BOOK / LOCAL ONLY</p>
        <h2>Saved places.</h2>
        <p>
          Addresses saved at checkout are now managed in your profile. No
          address book service is connected.
        </p>
        <Link className="text-link" to="/checkout">
          ADD AN ADDRESS IN CHECKOUT ↗
        </Link>
      </section>
    ) : section === "orders" ? (
      <section className="account-card">
        <p className="store-eyebrow">ORDER HISTORY</p>
        <h2>Paper trail.</h2>
        {ordersQuery.data?.length ? (
          <div className="account-order-list">
            {ordersQuery.data.map((order) => (
              <Link key={order.id} to={`/account/orders/${order.id}`}>
                <span>
                  {order.id}
                  <small>
                    {new Date(order.createdAt).toLocaleDateString()}
                  </small>
                </span>
                <strong>{formatCurrency(order.total, order.currency)} ↗</strong>
              </Link>
            ))}
          </div>
        ) : (
          <p>No orders are saved in this browser yet.</p>
        )}
      </section>
    ) : section === "order-detail" ? (
      <section className="account-card">
        <p className="store-eyebrow">ORDER DETAIL</p>
        <h2>{orderQuery.data?.id ?? "Order not found."}</h2>
        {orderQuery.data ? (
          <>
            <p>Status: {orderQuery.data.status}. No payment was made.</p>
            {orderQuery.data.lines.map((line, index) => (
              <p key={`${line.productId}-${index}`}>
                {line.quantity} × {line.productId} / {line.size} / {line.color}
              </p>
            ))}
            <strong>
              {formatCurrency(orderQuery.data.total, orderQuery.data.currency)}
            </strong>
          </>
        ) : (
          <Link to="/account/orders">BACK TO ORDERS ↗</Link>
        )}
      </section>
    ) : (
      <section className="account-card">
        <p className="store-eyebrow">
          GOOD TO SEE YOU / {API_MODE ? "LOCAL API ACCOUNT" : "ORDER REVIEW"}
        </p>
        <h2>{currentEmail}</h2>
        <p>
          {API_MODE
            ? "You are signed in to this development API. Profile edits, saved addresses and verified email are not available yet."
            : "This session exists only in local browser storage. There is no verified login."}
        </p>
        <div className="account-dashboard-links">
          <Link to="/account/profile">PROFILE ↗</Link>
          <Link to="/account/addresses">ADDRESSES ↗</Link>
          <Link to="/account/orders">ORDER HISTORY ↗</Link>
          <Link to="/wishlist">SAVED PIECES ↗</Link>
          {API_MODE && isAdminRole(authUser?.role) && (
            <Link to="/admin">OWNER CONSOLE ↗</Link>
          )}
        </div>
        <button type="button" onClick={signOut}>
          SIGN OUT ↗
        </button>
      </section>
    );

  return (
    <div className="storefront-page account-page">
      <section className="simple-page-hero compact">
        <p className="store-eyebrow">CREWWW / YOUR PLACE</p>
        <h1>
          The <em>crew.</em>
        </h1>
        <p className="page-hero-copy">
          A locally simulated account area for M3 review.
        </p>
      </section>
      <div className="account-layout">
        <nav className="account-nav" aria-label="Account navigation">
          <Link to="/account">Overview</Link>
          <Link to="/account/profile">Profile</Link>
          <Link to="/account/addresses">Addresses</Link>
          <Link to="/account/orders">Orders</Link>
          {API_MODE && isAdminRole(authUser?.role) && (
            <Link to="/admin">Owner console</Link>
          )}
          <button type="button" onClick={signOut}>
            Sign out
          </button>
        </nav>
        {profileContent}
      </div>
    </div>
  );
}

export function OAuthCallbackPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("FINISHING SIGN-IN…");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") ?? "";
    if (params.get("status") !== "ok" || !code) {
      setMessage(
        params.get("reason") === "access_denied"
          ? "Sign-in was cancelled at the provider."
          : "That sign-in link is no longer valid. Try again.",
      );
      return;
    }
    let alive = true;
    void (async () => {
      let user: AuthUser | null = null;
      try {
        user = await apiAuthService.exchangeOAuthCode(code);
      } catch {
        user = null;
      }
      if (!alive) return;
      if (!user) {
        setMessage("The provider sign-in did not complete. Try again.");
        return;
      }
      try {
        useCommerceStore
          .getState()
          .setRemoteCart(await apiCommerceService.getCart());
      } catch {
        /* The cart page retries once the session settles. */
      }
      navigate("/account", { replace: true });
    })();
    return () => {
      alive = false;
    };
  }, [navigate]);

  return (
    <div className="storefront-page auth-page">
      <section className="auth-panel">
        <p className="store-eyebrow">CREWWW / YOUR ACCOUNT</p>
        <h1>
          One <em>moment.</em>
        </h1>
        <p role="status">{message}</p>
        <div className="auth-links">
          <Link to="/login">Back to sign in</Link>
          <Link to="/register">Create account</Link>
        </div>
      </section>
    </div>
  );
}
