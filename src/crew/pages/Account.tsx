import {
  OrderProgress,
  orderStatusLabel,
  orderStep,
} from "../ui/OrderProgress";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { commerceService } from "../../app/services";
import { API_MODE } from "../../config/runtime";
import { endPreviewSession, startPreviewSession } from "../lib/previewSession";
import { isAdminRole } from "../../lib/isAdmin";
import { useSeo } from "../../lib/useSeo";
import {
  apiAuthService,
  type AddressInput,
  type ProfileAddress,
} from "../../services/apiAuthService";
import { apiCommerceService } from "../../services/apiCommerceService";
import { useAuthStore, type AuthUser } from "../../state/authStore";
import { useCommerceStore } from "../../state/commerceStore";
import type { DemoOrder } from "../../domain/commerce";
import { useUiStore } from "../../state/uiStore";
import { Horizon } from "../horizon/Horizon";
import { editorialFor, editorials } from "../data/editorial";
import { thing, thingsOf } from "../data/things";
import { useAllProducts } from "../lib/catalog";
import { useWorldsOf, worldsOf } from "../lib/worldsOf";
import { EmptyHole } from "../ui/EmptyHole";
import { HoleBand, type BandPlace } from "../ui/HoleBand";
import { SolarSystem, type Body } from "../ui/SolarSystem";
import { WorldDoors } from "../ui/WorldDoors";
import { useLineName } from "./Commerce";
import { SavedPieces } from "./Saved";
import { formatPrice } from "../lib/money";
import "../styles/account.css";
import {
  egyptianMobile,
  formatMobileInput,
  GOVERNORATE_NAMES,
  GOVERNORATES,
  internationalMobile,
  matchGovernorate,
} from "../lib/egypt";

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

/** The signed-in user's email (API session or preview session), and log out. */
function useAccountEmail(): [string | undefined, () => void] {
  const user = useAuthStore((state) => state.user);
  const signOut = () => {
    if (API_MODE) {
      void apiAuthService.logout();
      useAuthStore.getState().clearSession();
      useCommerceStore.getState().setRemoteWishlist([]);
      useCommerceStore.getState().setRemoteCart([]);
    } else {
      endPreviewSession();
    }
  };
  return [user?.email, signOut];
}

async function loadRemoteBag() {
  try {
    useCommerceStore
      .getState()
      .setRemoteCart(await apiCommerceService.getCart());
  } catch {
    /* the cart retries when the session settles */
  }
  try {
    useCommerceStore
      .getState()
      .setRemoteWishlist(await apiCommerceService.getWishlist());
  } catch {
    /* a new account may not have a wishlist yet */
  }
}

/* ------------------------------------------------------------------ */
/* Sign in, register, forgot password                                  */
/* ------------------------------------------------------------------ */

const PROVIDER_LABELS: Record<string, string> = {
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
};

function SocialSignIn() {
  const [providers, setProviders] = useState<string[]>([]);
  useEffect(() => {
    if (!API_MODE) return undefined;
    let alive = true;
    void apiAuthService
      .socialProviders()
      .then((list) => alive && setProviders(list.map((item) => item.name)))
      .catch(() => alive && setProviders([]));
    return () => {
      alive = false;
    };
  }, []);
  if (!providers.length) return null;
  return (
    <div className="social">
      <p className="social-or">or</p>
      {providers.map((provider) => (
        <a
          key={provider}
          className="btn btn--line btn--wide"
          href={apiAuthService.oauthStartUrl(provider)}
        >
          Continue with {PROVIDER_LABELS[provider] ?? provider}
        </a>
      ))}
      <p className="field-hint">
        The provider shares your name and email with CREW.
      </p>
    </div>
  );
}

/** The top of a hoodie's hang tag, with the name written on it as typed. */
function HangTag({ name }: { name?: string }) {
  return (
    <div className="auth-tag" aria-hidden="true">
      <span className="auth-tag-hole" />
      {name !== undefined && (
        <span className="auth-tag-name">
          <span>This belongs to</span>
          <b>{name.trim() || "\u00a0"}</b>
        </span>
      )}
      <span className="auth-tag-mark" />
    </div>
  );
}

/**
 * Log in, register and the pages around them: the badge bending round the
 * black hole, the page's title under it, and the form on a hoodie's hang
 * tag. The tag takes the name (or email) as it is typed, the way a label is
 * filled in by hand. The hole is off to the side; the form itself is still.
 */
function AuthScene({
  title,
  intro,
  name,
  status = false,
  children,
}: {
  title: string;
  intro?: ReactNode;
  /** What is written on the tag; undefined for a tag with no name line. */
  name?: string;
  status?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="page auth">
      <Horizon
        className="auth-hole"
        ate
        backdrop={{ kind: "mark" }}
        placement={{ wide: [0.5, 0.54], narrow: [0.5, 0.56], size: 0.34 }}
        pointer
      />
      <div className="auth-scene" role={status ? "status" : undefined}>
        <header className="auth-head">
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
        </header>
        <div className="auth-panel paper-panel">
          <HangTag name={name} />
          {children}
        </div>
      </div>
    </div>
  );
}

type AuthMode = "login" | "register" | "forgot";
const AUTH_COPY: Record<
  AuthMode,
  { title: string; intro: string; action: string; path: string }
> = {
  login: {
    title: "Log in",
    intro: "Your orders, saved pieces and addresses are kept here.",
    action: "Log in",
    path: "/login",
  },
  register: {
    title: "Create an account",
    intro: "Your orders, saved pieces and addresses, kept in one place.",
    action: "Create account",
    path: "/register",
  },
  forgot: {
    title: "Reset your password",
    intro:
      "Enter the email address you use with CREW and we’ll send you a link to choose a new password.",
    action: "Email me a reset link",
    path: "/forgot-password",
  },
};

export function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [written, setWritten] = useState("");
  const copy = AUTH_COPY[mode];
  useSeo({
    title: `${copy.title} — CREW`,
    description: `${copy.title} at CREW.`,
    path: copy.path,
  });

  // The tag is filled in as the form is: a name to register, else the email.
  const write = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const given = (field: string) => String(data.get(field) ?? "").trim();
    setWritten(
      mode === "register"
        ? `${given("firstName")} ${given("lastName")}`
        : given("email"),
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(data.get("password") ?? "");
    if (mode === "forgot") {
      if (!API_MODE) {
        setMessage({
          text: "Preview build: reset emails are sent by the live shop only.",
          error: false,
        });
        return;
      }
      setBusy(true);
      setMessage(null);
      try {
        await apiAuthService.requestPasswordReset(email);
        setSentTo(email);
      } catch (cause) {
        setMessage({
          text:
            cause instanceof Error
              ? cause.message
              : "The reset email could not be requested. Try again.",
          error: true,
        });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!API_MODE) {
      startPreviewSession(email);
      navigate("/account");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "register")
        await apiAuthService.register(
          email,
          password,
          String(data.get("firstName") ?? "").trim(),
          String(data.get("lastName") ?? "").trim(),
        );
      else await apiAuthService.login(email, password);
      await loadRemoteBag();
      navigate("/account");
    } catch (cause) {
      setMessage({
        text:
          cause instanceof Error
            ? cause.message
            : "That didn’t work. Check your details and try again.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  if (sentTo)
    return (
      <AuthScene title="Check your email" name={sentTo} status>
        <p>
          If <strong>{sentTo}</strong> has a CREW account, a link to choose a
          new password is on its way. The link works for one hour.
        </p>
        <p className="field-hint">
          Nothing after a few minutes? Check your spam folder, or ask for
          another link.
        </p>
        <p className="auth-links">
          <button type="button" className="link" onClick={() => setSentTo("")}>
            Send another link
          </button>
          <Link className="link" to="/login">
            Back to log in
          </Link>
        </p>
      </AuthScene>
    );

  return (
    <AuthScene title={copy.title} intro={copy.intro} name={written}>
      {!API_MODE && (
        <p className="notice">
          Preview build: accounts are kept in this browser only.
        </p>
      )}
      <form
        className="stack"
        onSubmit={(event) => void submit(event)}
        onInput={write}
      >
        {mode === "register" && (
          <div className="field-grid">
            <div className="field">
              <label htmlFor="a-first">First name</label>
              <input
                id="a-first"
                name="firstName"
                autoComplete="given-name"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="a-last">Last name</label>
              <input
                id="a-last"
                name="lastName"
                autoComplete="family-name"
                required
              />
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="a-email">Email</label>
          <input
            id="a-email"
            type="email"
            name="email"
            autoComplete="email"
            required
          />
        </div>
        {mode !== "forgot" && (
          <div className="field">
            <label htmlFor="a-password">Password</label>
            <input
              id="a-password"
              type="password"
              name="password"
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              minLength={API_MODE ? 12 : 8}
              aria-describedby={
                mode === "register" ? "a-password-hint" : undefined
              }
              required
            />
            {mode === "register" && (
              <p id="a-password-hint" className="field-hint">
                At least {API_MODE ? 12 : 8} characters.
              </p>
            )}
          </div>
        )}
        {message && (
          <p
            className={message.error ? "form-error" : "form-note"}
            role={message.error ? "alert" : "status"}
          >
            {message.text}
          </p>
        )}
        <button
          className="btn btn--dark btn--wide"
          type="submit"
          disabled={busy}
        >
          {busy ? "One moment…" : copy.action}
        </button>
      </form>
      {mode !== "forgot" && <SocialSignIn />}
      <p className="auth-links">
        {mode !== "login" && (
          <Link className="link" to="/login">
            Log in
          </Link>
        )}
        {mode !== "register" && (
          <Link className="link" to="/register">
            Create an account
          </Link>
        )}
        {mode === "login" && (
          <Link className="link" to="/forgot-password">
            Forgot password?
          </Link>
        )}
      </p>
      {mode !== "forgot" && (
        <p className="field-hint">
          No account needed to order: checkout works as a guest.
        </p>
      )}
    </AuthScene>
  );
}

/** Reads the token once, then takes it out of the address bar and history. */
function useResetToken(): string {
  const [token] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("token") ?? "";
  });
  useEffect(() => {
    if (token && typeof window !== "undefined")
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
  }, [token]);
  return token;
}

export function ResetPasswordPage() {
  const token = useResetToken();
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>(
    {},
  );
  const [failure, setFailure] = useState<{
    text: string;
    expired: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useSeo({
    title: "Choose a new password — CREW",
    description: "Choose a new password.",
    path: "/reset-password",
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    const found: typeof errors = {};
    if (password.length < 12) found.password = "Use at least 12 characters.";
    if (!found.password && confirm !== password)
      found.confirm = "The two passwords don’t match.";
    setErrors(found);
    if (found.password || found.confirm) {
      form
        .querySelector<HTMLElement>(
          found.password ? "#r-password" : "#r-confirm",
        )
        ?.focus();
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await apiAuthService.confirmPasswordReset(token, password);
      useAuthStore.getState().clearSession();
      setDone(true);
    } catch (cause) {
      const expired =
        cause instanceof Error &&
        "code" in cause &&
        cause.code === "invalid_reset_token";
      setFailure({
        text:
          cause instanceof Error
            ? cause.message
            : "Your password could not be changed. Try again.",
        expired,
      });
    } finally {
      setBusy(false);
    }
  };

  if (!token || !API_MODE)
    return (
      <AuthScene title="This link is incomplete">
        <p>Open the link from the email again, or ask for a new one.</p>
        <p className="auth-links">
          <Link className="btn btn--dark" to="/forgot-password">
            Send a new link
          </Link>
        </p>
      </AuthScene>
    );

  if (done)
    return (
      <AuthScene title="Password changed" status>
        <p>You’ve been signed out everywhere. Log in with your new password.</p>
        <p className="auth-links">
          <Link className="btn btn--dark" to="/login">
            Log in
          </Link>
        </p>
      </AuthScene>
    );

  return (
    <AuthScene title="Choose a new password">
      <form
        className="stack"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <div className={`field${errors.password ? " field--error" : ""}`}>
          <label htmlFor="r-password">New password</label>
          <input
            id="r-password"
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={12}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? "r-password-error" : "r-password-hint"
            }
            required
          />
          {errors.password ? (
            <p id="r-password-error" className="field-error">
              {errors.password}
            </p>
          ) : (
            <p id="r-password-hint" className="field-hint">
              At least 12 characters.
            </p>
          )}
        </div>
        <div className={`field${errors.confirm ? " field--error" : ""}`}>
          <label htmlFor="r-confirm">Type it again</label>
          <input
            id="r-confirm"
            type="password"
            name="confirm"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirm)}
            aria-describedby={errors.confirm ? "r-confirm-error" : undefined}
            required
          />
          {errors.confirm && (
            <p id="r-confirm-error" className="field-error">
              {errors.confirm}
            </p>
          )}
        </div>
        {failure && (
          <p className="form-error" role="alert">
            {failure.text}{" "}
            {failure.expired && (
              <Link className="link" to="/forgot-password">
                Send a new link
              </Link>
            )}
          </p>
        )}
        <button
          className="btn btn--dark btn--wide"
          type="submit"
          disabled={busy}
        >
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
    </AuthScene>
  );
}

export function OAuthCallbackPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Finishing sign-in…");
  const [failed, setFailed] = useState(false);
  useSeo({
    title: "Signing in — CREW",
    description: "Finishing sign-in.",
    path: "/auth/callback",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") ?? "";
    if (params.get("status") !== "ok" || !code) {
      setFailed(true);
      setMessage(
        params.get("reason") === "access_denied"
          ? "Sign-in was cancelled at the provider."
          : "That sign-in link is no longer valid. Try again.",
      );
      return undefined;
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
        setFailed(true);
        setMessage("The provider sign-in did not complete. Try again.");
        return;
      }
      await loadRemoteBag();
      navigate("/account", { replace: true });
    })();
    return () => {
      alive = false;
    };
  }, [navigate]);

  return (
    <AuthScene title={failed ? "Sign-in didn’t finish" : "One moment"}>
      <p role={failed ? "alert" : "status"}>{message}</p>
      {failed && (
        <p className="auth-links">
          <Link className="link" to="/login">
            Back to log in
          </Link>
        </p>
      )}
    </AuthScene>
  );
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

type Section =
  "overview" | "profile" | "addresses" | "orders" | "order" | "saved";

const statusLabel = orderStatusLabel;
const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

function useOrders(enabled: boolean) {
  return useQuery({
    queryKey: ["crew", "orders"],
    queryFn: async () => [
      ...(API_MODE
        ? await apiCommerceService.listOrders()
        : await commerceService.listDemoOrders()),
    ],
    enabled,
  });
}

/** What is in an order, in its prints' own objects. */
function OrderThings({ order }: { order: DemoOrder }) {
  const products = useAllProducts().data ?? [];
  const slugs = worldsOf([{ lines: order.lines }], products);
  return (
    <span className="orders-things" aria-hidden="true">
      {thingsOf(slugs, Math.min(4, Math.max(1, slugs.length))).map((name) => (
        <img key={name} src={thing(name)} alt="" width={40} height={40} />
      ))}
    </span>
  );
}

/** A planet on its way along four stops. The words beside it say which. */
function OrderPath({ status }: { status?: string }) {
  const step = orderStep(status);
  if (step === null) return null;
  return (
    <span className="orders-path" aria-hidden="true">
      {[0, 1, 2, 3].map((stop) =>
        stop === step ? (
          <img key={stop} src={thing("planet")} alt="" width={26} height={26} />
        ) : (
          <i key={stop} data-done={stop < step ? "" : undefined} />
        ),
      )}
    </span>
  );
}

function OrdersList({ limit }: { limit?: number }) {
  const orders = useOrders(true);
  if (orders.isPending) return <p role="status">Loading orders…</p>;
  if (orders.isError)
    return (
      <div role="alert">
        <p>Your orders could not load.</p>
        <button
          type="button"
          className="btn btn--line"
          onClick={() => void orders.refetch()}
        >
          Try again
        </button>
      </div>
    );
  const list = limit ? orders.data.slice(0, limit) : orders.data;
  if (!list.length)
    return (
      <div className="state state--inline">
        <p>No orders yet.</p>
        <Link className="btn btn--dark" to="/shop">
          Shop the collection
        </Link>
      </div>
    );
  return (
    <ul className="orders">
      {list.map((order) => (
        <li key={order.id}>
          <Link className="orders-row" to={`/account/orders/${order.id}`}>
            <OrderThings order={order} />
            <span className="orders-what">
              <span className="orders-id">{order.id.slice(0, 8)}</span>
              <span className="orders-date">{dateLabel(order.createdAt)}</span>
            </span>
            <span className="orders-status">
              <span>{statusLabel(order.serverStatus)}</span>
              <OrderPath status={order.serverStatus} />
            </span>
            <strong>{formatPrice(order.total, order.currency)}</strong>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function OrderDetail() {
  const { orderId = "" } = useParams();
  const order = useQuery({
    queryKey: ["crew", "order", orderId],
    queryFn: () =>
      API_MODE
        ? apiCommerceService.getOrder(orderId)
        : commerceService.getDemoOrder(orderId),
    enabled: Boolean(orderId),
  });
  if (order.isPending) return <p role="status">Loading order…</p>;
  if (order.isError || !order.data)
    return (
      <div role="alert">
        <h2>Order not found</h2>
        <Link className="link" to="/account/orders">
          Back to orders
        </Link>
      </div>
    );
  const data = order.data;
  return <OrderSummary order={data} />;
}

function OrderSummary({ order: data }: { order: DemoOrder }) {
  const lineName = useLineName();
  return (
    <div className="order-detail">
      <h2>Order {data.id}</h2>
      <p>
        {dateLabel(data.createdAt)}. {statusLabel(data.serverStatus)}. Cash on
        delivery.
      </p>
      <OrderProgress status={data.serverStatus} />
      <ul className="lines">
        {data.lines.map((line, index) => (
          <li
            className="line line--plain"
            key={`${line.sku ?? line.productId}-${index}`}
          >
            <div className="line-body">
              <span className="line-name">{lineName(line)}</span>
              <span className="line-meta">
                {line.color}, size {line.size}, quantity {line.quantity}
              </span>
            </div>
            {line.unitPrice !== undefined && (
              <span className="line-price">
                {formatPrice(line.unitPrice * line.quantity, data.currency)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <dl className="totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{formatPrice(data.subtotal, data.currency)}</dd>
        </div>
        <div>
          <dt>Delivery</dt>
          <dd>
            {data.delivery === 0
              ? "Free"
              : formatPrice(data.delivery, data.currency)}
          </dd>
        </div>
        <div className="totals-grand">
          <dt>Total</dt>
          <dd>{formatPrice(data.total, data.currency)}</dd>
        </div>
      </dl>
      <Link className="link" to="/account/orders">
        All orders
      </Link>
    </div>
  );
}

function useProfile() {
  const client = useQueryClient();
  const notice = useUiStore((state) => state.showNotice);
  const query = useQuery({
    queryKey: ["customer-profile"],
    queryFn: apiAuthService.getProfile,
  });
  const saved = (message: string) => {
    void client.invalidateQueries({ queryKey: ["customer-profile"] });
    notice(message);
  };
  return { query, saved };
}

function ProfilePanel() {
  const { query, saved } = useProfile();
  const [error, setError] = useState("");
  const [written, setWritten] = useState<string>();
  const mutation = useMutation({
    mutationFn: apiAuthService.updateProfile,
    onSuccess: () => {
      setError("");
      saved("Profile saved.");
    },
    onError: (cause) =>
      setError(
        cause instanceof Error
          ? cause.message
          : "Your profile could not be saved.",
      ),
  });
  if (query.isPending) return <p role="status">Loading profile…</p>;
  if (query.isError)
    return (
      <div role="alert">
        <p>Your profile could not load.</p>
        <button
          type="button"
          className="btn btn--line"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </div>
    );
  const profile = query.data;
  return (
    <form
      className="stack"
      onInput={(event) => {
        const data = new FormData(event.currentTarget);
        setWritten(
          `${String(data.get("first_name") ?? "")} ${String(data.get("last_name") ?? "")}`,
        );
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const typed = String(data.get("phone") ?? "").trim();
        const mobile = typed ? egyptianMobile(typed) : "";
        if (mobile === null) {
          setError(
            "Enter an Egyptian mobile number: 11 digits starting 010, 011, 012 or 015.",
          );
          return;
        }
        mutation.mutate({
          first_name: String(data.get("first_name") ?? "").trim(),
          last_name: String(data.get("last_name") ?? "").trim(),
          phone: mobile ? internationalMobile(mobile) : "",
        });
      }}
    >
      <HangTag name={written ?? `${profile.first_name} ${profile.last_name}`} />
      <h2>Profile</h2>
      <div className="field-grid">
        <div className="field">
          <label htmlFor="p-first">First name</label>
          <input
            id="p-first"
            name="first_name"
            defaultValue={profile.first_name}
            autoComplete="given-name"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="p-last">Last name</label>
          <input
            id="p-last"
            name="last_name"
            defaultValue={profile.last_name}
            autoComplete="family-name"
            required
          />
        </div>
        <MobileField
          id="p-phone"
          name="phone"
          initial={profile.phone}
          hint="Used for courier calls about your orders."
        />
        <div className="field">
          <span className="field-label">Email</span>
          <p className="field-static">{profile.email}</p>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="btn btn--dark"
        type="submit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

/** The +20 Egyptian mobile input, formatted as you type. */
function MobileField({
  id,
  name,
  initial,
  hint,
}: {
  id: string;
  name: string;
  initial: string;
  hint?: string;
}) {
  const [value, setValue] = useState(
    formatMobileInput(egyptianMobile(initial) ?? initial),
  );
  return (
    <div className="field">
      <label htmlFor={id}>Mobile number</label>
      <span className="field-prefixed">
        <span className="field-prefix" aria-hidden="true">
          +20
        </span>
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          placeholder="010 1234 5678"
          value={value}
          onChange={(event) => setValue(formatMobileInput(event.target.value))}
          autoComplete="tel"
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
      </span>
      {hint && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

const EMPTY_ADDRESS: AddressInput = {
  label: "",
  full_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postal_code: "",
  country_code: "EG",
  is_default_shipping: false,
  is_default_billing: false,
};

function AddressForm({
  initial,
  busy,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: AddressInput;
  busy: boolean;
  error: string;
  submitLabel: string;
  onSubmit: (values: AddressInput) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState({
    ...initial,
    region: matchGovernorate(initial.region) ?? "",
  });
  const [problem, setProblem] = useState("");
  const set =
    (key: keyof AddressInput) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setDraft((current) => ({ ...current, [key]: event.target.value }));
  const id = (name: string) => `ad-${initial.line1 ? "e" : "n"}-${name}`;
  const cities = GOVERNORATES[draft.region] ?? [];
  const [otherCity, setOtherCity] = useState(
    Boolean(initial.city) && !cities.includes(initial.city),
  );
  return (
    <form
      className="stack address-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!event.currentTarget.reportValidity()) return;
        const mobile = draft.phone ? egyptianMobile(draft.phone) : "";
        if (mobile === null) {
          setProblem(
            "Enter an Egyptian mobile number: 11 digits starting 010, 011, 012 or 015.",
          );
          return;
        }
        if (draft.postal_code && !/^\d{5}$/.test(draft.postal_code)) {
          setProblem("Egyptian postcodes have 5 digits.");
          return;
        }
        setProblem("");
        onSubmit({
          ...draft,
          phone: mobile ? internationalMobile(mobile) : "",
        });
      }}
    >
      <div className="field-grid">
        <div className="field">
          <label htmlFor={id("name")}>Full name</label>
          <input
            id={id("name")}
            value={draft.full_name}
            onChange={set("full_name")}
            autoComplete="name"
            required
          />
        </div>
        <div className="field">
          <label htmlFor={id("phone")}>Mobile number</label>
          <span className="field-prefixed">
            <span className="field-prefix" aria-hidden="true">
              +20
            </span>
            <input
              id={id("phone")}
              type="tel"
              inputMode="numeric"
              placeholder="010 1234 5678"
              value={formatMobileInput(
                egyptianMobile(draft.phone) ?? draft.phone,
              )}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  phone: formatMobileInput(event.target.value),
                }))
              }
              autoComplete="tel"
            />
          </span>
        </div>
        <div className="field">
          <label htmlFor={id("line1")}>Street address</label>
          <input
            id={id("line1")}
            value={draft.line1}
            onChange={set("line1")}
            autoComplete="address-line1"
            required
          />
        </div>
        <div className="field">
          <label htmlFor={id("line2")}>Apartment, floor, building</label>
          <input
            id={id("line2")}
            value={draft.line2}
            onChange={set("line2")}
            autoComplete="address-line2"
          />
        </div>
        <div className="field">
          <label htmlFor={id("region")}>Governorate</label>
          <select
            id={id("region")}
            value={draft.region}
            onChange={(event) => {
              setOtherCity(false);
              setDraft((current) => ({
                ...current,
                region: event.target.value,
                city: "",
              }));
            }}
            autoComplete="address-level1"
            required
          >
            <option value="" disabled>
              Choose…
            </option>
            {GOVERNORATE_NAMES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={id("city")}>City or area</label>
          <select
            id={id("city")}
            value={otherCity ? "__other" : draft.city}
            disabled={!draft.region}
            onChange={(event) => {
              const other = event.target.value === "__other";
              setOtherCity(other);
              setDraft((current) => ({
                ...current,
                city: other ? "" : event.target.value,
              }));
            }}
            autoComplete="address-level2"
            required={!otherCity}
          >
            <option value="" disabled>
              {draft.region ? "Choose…" : "Choose the governorate first"}
            </option>
            {cities.map((name) => (
              <option key={name}>{name}</option>
            ))}
            <option value="__other">Somewhere else…</option>
          </select>
          {otherCity && (
            <input
              className="field-follow"
              aria-label="Your city or area"
              placeholder="Type your city or area"
              value={draft.city}
              onChange={set("city")}
              maxLength={100}
              required
            />
          )}
        </div>
        <div className="field">
          <label htmlFor={id("postcode")}>Postcode</label>
          <input
            id={id("postcode")}
            value={draft.postal_code}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                postal_code: event.target.value.replace(/\D/g, "").slice(0, 5),
              }))
            }
            inputMode="numeric"
            autoComplete="postal-code"
          />
        </div>
        <div className="field">
          <label htmlFor={id("label")}>Address name</label>
          <input
            id={id("label")}
            value={draft.label}
            onChange={set("label")}
            placeholder="Home, work"
            maxLength={60}
            required
          />
        </div>
      </div>
      {(problem || error) && (
        <p className="form-error" role="alert">
          {problem || error}
        </p>
      )}
      <div className="row">
        <button className="btn btn--dark" type="submit" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button className="btn btn--line" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function AddressCard({
  address,
  isDefault,
  onSaved,
}: {
  address: ProfileAddress;
  isDefault: boolean;
  onSaved: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const fail = (cause: unknown) =>
    setError(
      cause instanceof Error ? cause.message : "That didn’t save. Try again.",
    );
  const edit = useMutation({
    mutationFn: (values: AddressInput) =>
      apiAuthService.updateAddress(address.id, values),
    onSuccess: () => {
      setEditing(false);
      onSaved("Address saved.");
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: () => apiAuthService.deleteAddress(address.id),
    onSuccess: () => onSaved("Address removed."),
    onError: fail,
  });
  const makeDefault = useMutation({
    mutationFn: () => apiAuthService.setDefaultAddress(address.id, "shipping"),
    onSuccess: () => onSaved("Default address updated."),
    onError: fail,
  });
  if (editing) {
    const { id: _id, created_at: _c, updated_at: _u, ...values } = address;
    return (
      <li className="address">
        <AddressForm
          initial={values}
          busy={edit.isPending}
          error={error}
          submitLabel="Save address"
          onSubmit={(next) => edit.mutate(next)}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }
  return (
    <li className="address" data-default={isDefault ? "" : undefined}>
      {isDefault && (
        <img
          className="address-house"
          src={thing("beach-house")}
          alt=""
          width={76}
          height={76}
        />
      )}
      <p className="address-label">
        {address.label || "Address"}{" "}
        {isDefault && <span className="tag">Default</span>}
      </p>
      <address>
        {address.full_name}
        <br />
        {address.line1}
        {address.line2 && (
          <>
            <br />
            {address.line2}
          </>
        )}
        <br />
        {[address.city, address.region, address.postal_code]
          .filter(Boolean)
          .join(", ")}
        {address.phone && (
          <>
            <br />
            {address.phone}
          </>
        )}
      </address>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="link" type="button" onClick={() => setEditing(true)}>
          Edit
        </button>
        {!isDefault && (
          <button
            className="link"
            type="button"
            disabled={makeDefault.isPending}
            onClick={() => makeDefault.mutate()}
          >
            Make default
          </button>
        )}
        <button
          className="link"
          type="button"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm("Remove this address?")) remove.mutate();
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

function AddressesPanel() {
  const { query, saved } = useProfile();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: apiAuthService.createAddress,
    onSuccess: () => {
      setAdding(false);
      setError("");
      saved("Address added.");
    },
    onError: (cause) =>
      setError(
        cause instanceof Error ? cause.message : "That address didn’t save.",
      ),
  });
  if (query.isPending) return <p role="status">Loading addresses…</p>;
  if (query.isError)
    return (
      <div role="alert">
        <p>Your addresses could not load.</p>
        <button
          type="button"
          className="btn btn--line"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </div>
    );
  const { default_shipping_address_id } = query.data;
  // Where the next order goes, first.
  const addresses = [...query.data.addresses].sort(
    (a, b) =>
      Number(b.id === default_shipping_address_id) -
      Number(a.id === default_shipping_address_id),
  );
  return (
    <div className="stack">
      <h2>Addresses</h2>
      {addresses.length ? (
        <ul className="addresses">
          {addresses.map((address) => (
            <AddressCard
              key={address.id}
              address={address}
              isDefault={address.id === default_shipping_address_id}
              onSaved={saved}
            />
          ))}
        </ul>
      ) : (
        !adding && <p>No saved addresses yet.</p>
      )}
      {adding ? (
        <AddressForm
          initial={EMPTY_ADDRESS}
          busy={create.isPending}
          error={error}
          submitLabel="Add address"
          onSubmit={(values) => create.mutate(values)}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button
          className="btn btn--line"
          type="button"
          onClick={() => setAdding(true)}
        >
          Add an address
        </button>
      )}
    </div>
  );
}

/**
 * The overview: the visitor's CREW pass (their name and real counts, nothing
 * invented), three ways onward, then the latest orders on paper.
 */
function AccountOverview({
  name,
  email,
}: {
  name: string | undefined;
  email: string;
}) {
  const orders = useOrders(true);
  const saved = useCommerceStore((state) => state.wishlist.length);
  const count = orders.data?.length;
  const latest = orders.data?.[0];
  const yours = useWorldsOf(orders.data ?? []);
  return (
    <div className="acct-overview">
      <article className="acct-pass" aria-label="Your CREW pass">
        <span className="acct-pass-hole" aria-hidden="true" />
        <span className="acct-pass-mark logo-mark" aria-hidden="true" />
        <div className="acct-pass-who">
          <span className="acct-pass-label">Crew member</span>
          <strong className="acct-pass-name">{name || email}</strong>
          {name && <span className="acct-pass-email">{email}</span>}
        </div>
        <dl className="acct-pass-stats">
          <div>
            <dt>Orders</dt>
            <dd>{count === undefined ? "–" : count}</dd>
          </div>
          <div>
            <dt>Saved</dt>
            <dd>{saved}</dd>
          </div>
        </dl>
        <span className="acct-pass-drop">Drop 02 · Psychedelic Minds</span>
      </article>

      <ul className="acct-tiles">
        <li>
          <Link
            className="acct-tile"
            to={latest ? `/account/orders/${latest.id}` : "/shop"}
          >
            <span className="acct-tile-label">Latest order</span>
            <strong className="acct-tile-value">
              {latest
                ? statusLabel(latest.serverStatus)
                : orders.isPending
                  ? "Loading…"
                  : "Nothing yet"}
            </strong>
            <span className="acct-tile-meta">
              {latest
                ? `${dateLabel(latest.createdAt)} · ${formatPrice(latest.total, latest.currency)}`
                : "Five pieces in the drop"}
            </span>
            <span className="acct-tile-go" aria-hidden="true">
              →
            </span>
          </Link>
        </li>
        <li>
          <Link className="acct-tile" to="/saved">
            <span className="acct-tile-label">Saved pieces</span>
            <strong className="acct-tile-value">
              {saved === 0
                ? "None saved"
                : `${saved} ${saved === 1 ? "piece" : "pieces"}`}
            </strong>
            <span className="acct-tile-meta">
              {saved === 0
                ? "Save a piece from its page"
                : "Ready when you are"}
            </span>
            <span className="acct-tile-go" aria-hidden="true">
              →
            </span>
          </Link>
        </li>
        <li>
          <Link className="acct-tile" to="/account/addresses">
            <span className="acct-tile-label">Delivery</span>
            <strong className="acct-tile-value">Addresses</strong>
            <span className="acct-tile-meta">
              Egypt-wide · cash on delivery
            </span>
            <span className="acct-tile-go" aria-hidden="true">
              →
            </span>
          </Link>
        </li>
      </ul>

      <section className="acct-worlds" aria-labelledby="acct-worlds">
        <div className="acct-panel-head">
          <h2 id="acct-worlds">Worlds you wear</h2>
          <span className="acct-worlds-count">
            {yours.length} of {editorials.length}
          </span>
        </div>
        <p>
          {yours.length === 0
            ? "Order a piece and its world lights up here. You can look around all five now."
            : yours.length === editorials.length
              ? "All five are yours."
              : "The ones you’ve ordered are lit. The rest are open to look around."}
        </p>
        <WorldDoors yours={yours} />
      </section>

      <section className="paper-panel stack" aria-labelledby="acct-recent">
        <div className="acct-panel-head">
          <h2 id="acct-recent">Recent orders</h2>
          <Link className="link" to="/account/orders">
            All orders
          </Link>
        </div>
        <OrdersList limit={3} />
      </section>
    </div>
  );
}

function PreviewOnly({ what }: { what: string }) {
  return (
    <div className="stack">
      <h2>{what}</h2>
      <p className="notice">
        This preview build has no account service, so {what.toLowerCase()} can’t
        be edited here.
      </p>
    </div>
  );
}

/** To the right of the greeting; on a phone, under it. */
const ACCOUNT_HOLE: BandPlace = {
  wide: [0.66, 0.38],
  narrow: [0.5, 0.47],
  size: 0.5,
};

const SAVED_HOLE: BandPlace = {
  wide: [0.6, 0.37],
  narrow: [0.72, 0.34],
  size: 0.6,
};
const SAVED_THINGS = ["vinyl", "paris", "disco", "eye", "cd"];

/** Your orders, addresses and saved pieces as bodies round the hole. */
function useSystem(signedIn: boolean, section: Section, owner: boolean) {
  const orders = useOrders(signedIn);
  const profile = useQuery({
    queryKey: ["customer-profile"],
    queryFn: apiAuthService.getProfile,
    enabled: signedIn && API_MODE,
  });
  const wishlist = useCommerceStore((state) => state.wishlist);
  const products = useAllProducts().data ?? [];
  const slugs = [
    ...new Set([
      ...worldsOf(orders.data ?? [], products),
      ...products.filter(({ id }) => wishlist.includes(id)).map((p) => p.slug),
    ]),
  ];
  const bodies: Body[] = [
    {
      key: "orders",
      label: "Orders",
      thing: "planet",
      to: "/account/orders",
      count: orders.data?.length,
    },
    {
      key: "profile",
      label: "Profile",
      thing: "dreamer",
      to: "/account/profile",
    },
    {
      key: "addresses",
      label: "Addresses",
      thing: "beach-house",
      to: "/account/addresses",
      count: profile.data?.addresses.length,
    },
    {
      key: "saved",
      label: "Saved",
      thing: "cassette",
      to: "/saved",
      count: wishlist.length,
    },
  ];
  if (owner)
    bodies.push({
      key: "owner",
      label: "Owner console",
      thing: "keyhole",
      to: "/admin",
      away: true,
    });
  return {
    bodies,
    chosen: section === "order" ? "orders" : section,
    owned: thingsOf(slugs, 9)
      .filter((name) => !bodies.some((body) => body.thing === name))
      .slice(0, 5),
    tints: slugs.flatMap((slug) => editorialFor(slug)?.tint ?? []),
  };
}

/**
 * The account and the saved pieces: one page under several addresses, so the
 * black hole and what circles it stay put while the sections change.
 */
export function AccountPage({ section = "overview" }: { section?: Section }) {
  const [email, signOut] = useAccountEmail();
  const user = useAuthStore((state) => state.user);
  const initialized = useAuthStore((state) => state.initialized);
  const owner = API_MODE && isAdminRole(user?.role);
  const system = useSystem(Boolean(email), section, owner);
  const saved = section === "saved";
  useSeo(
    saved
      ? {
          title: "Saved — CREW",
          description: "Pieces you saved.",
          path: "/saved",
        }
      : {
          title: "Account — CREW",
          description: "Your CREW account.",
          path: "/account",
        },
  );

  // Saved pieces are kept for guests too.
  if (saved && !email)
    return (
      <div className="page account">
        <HoleBand
          className="saved-band"
          place={SAVED_HOLE}
          things={system.owned.length ? system.owned : SAVED_THINGS}
          shown={5}
          tints={system.tints}
        >
          <div className="page-head">
            <h1>Saved</h1>
          </div>
        </HoleBand>
        <SavedPieces />
      </div>
    );

  if (!initialized)
    return (
      <div className="page" aria-busy="true">
        <div className="state state--page">
          <h1>Your account</h1>
          <p role="status">Checking your session…</p>
        </div>
      </div>
    );

  if (!email)
    return (
      <div className="page">
        <div className="state state--page">
          <EmptyHole
            things={["porthole", "round-door", "keyhole", "beach-house"]}
          />
          <h1>Your account</h1>
          <p>Log in to see your orders, addresses and saved pieces.</p>
          <div className="row row--centre">
            <Link className="btn btn--light" to="/login">
              Log in
            </Link>
            <Link className="btn btn--line" to="/register">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    );

  const name = user?.first_name;
  return (
    <div className="page account">
      <HoleBand
        className="account-band"
        place={ACCOUNT_HOLE}
        tints={system.tints}
        orbit={
          <SolarSystem
            bodies={system.bodies}
            chosen={system.chosen}
            owned={system.owned}
          />
        }
      >
        <div className="page-head account-head">
          <span className="account-kicker">Your account</span>
          <h1>{name ? `Hello, ${name}` : "Welcome back"}</h1>
          <p>Orders, saved pieces and delivery details, all in one place.</p>
        </div>
      </HoleBand>
      <div className="account-layout">
        <nav className="account-nav" aria-label="Account">
          <NavLink end to="/account">
            Overview
          </NavLink>
          <NavLink to="/account/orders">Orders</NavLink>
          <NavLink to="/account/profile">Profile</NavLink>
          <NavLink to="/account/addresses">Addresses</NavLink>
          <NavLink to="/saved">Saved</NavLink>
          {owner && <NavLink to="/admin">Owner console</NavLink>}
          <button type="button" className="link" onClick={signOut}>
            Log out
          </button>
        </nav>
        <section
          className={`account-main${section === "overview" || saved ? "" : " paper-panel"}`}
        >
          {section === "overview" && (
            <AccountOverview name={name} email={email} />
          )}
          {section === "orders" && (
            <div className="stack">
              <h2>Orders</h2>
              <OrdersList />
            </div>
          )}
          {section === "order" && <OrderDetail />}
          {section === "profile" &&
            (API_MODE ? <ProfilePanel /> : <PreviewOnly what="Profile" />)}
          {section === "addresses" &&
            (API_MODE ? <AddressesPanel /> : <PreviewOnly what="Addresses" />)}
          {saved && (
            <div className="stack">
              <h2>Saved</h2>
              <SavedPieces />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
