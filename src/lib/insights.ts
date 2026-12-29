import { API_BASE_URL, API_MODE } from "../config/runtime";
import type { AdminEvent, AdminEventType } from "../domain/admin";

const INSIGHTS_KEY = "crewww-insights";
const SESSION_KEY = "crewww-session-id";
const MAX_EVENTS = 600;

function sessionId(): string {
  if (typeof window === "undefined") return "prerender";
  try {
    let id = window.localStorage.getItem(SESSION_KEY);
    if (!id) {
      id =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "session-unknown";
  }
}

function isEvent(value: unknown): value is AdminEvent {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof (value as AdminEvent).id === "string" &&
    typeof (value as AdminEvent).type === "string" &&
    typeof (value as AdminEvent).createdAt === "string",
  );
}

export function readInsightEvents(): AdminEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(INSIGHTS_KEY) ?? "[]",
    );
    return Array.isArray(parsed) ? parsed.filter(isEvent) : [];
  } catch {
    return [];
  }
}

/**
 * Exactly one `page_view` per navigation. React can re-run the effect (e.g.
 * hydration re-mount), but a single navigation must not double-count. Keyed on
 * the router destination; `page_view` is only emitted on pathname changes.
 */
let lastPageViewKey: string | null = null;

/** Events wait here and leave together: every request counts towards
 *  Cloudflare's free daily limit, and one per event was half of a visit's. */
const SEND_AFTER_MS = 30_000;
const SEND_AT = 20;
let waiting: AdminEvent[] = [];
let timer: number | undefined;

function send(event: AdminEvent) {
  if (!API_MODE || typeof window === "undefined") return;
  waiting.push(event);
  if (waiting.length >= SEND_AT || document.visibilityState === "hidden")
    sendWaiting();
  else timer ??= window.setTimeout(sendWaiting, SEND_AFTER_MS);
}

/** Fire-and-forget delivery. Analytics must never block or break commerce. */
export function sendWaiting() {
  window.clearTimeout(timer);
  timer = undefined;
  if (!waiting.length) return;
  const events = waiting;
  waiting = [];
  try {
    const body = JSON.stringify({
      session_id: sessionId(),
      events: events.map((event) => ({
        type: event.type,
        product_id: event.productId ?? null,
        product_slug: event.productSlug ?? null,
        sku: event.sku ?? null,
        drop_slug: event.dropSlug ?? null,
        destination: event.destination ?? null,
        query: event.query ?? null,
      })),
    });
    const url = `${API_BASE_URL}/api/v1/analytics/events/batch`;
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* no-op */
  }
}

export function trackEvent(
  type: AdminEventType,
  meta: Partial<AdminEvent> = {},
) {
  if (typeof window === "undefined") return;
  if (type === "page_view") {
    const key = `${window.location.pathname}|${meta.destination ?? ""}`;
    if (lastPageViewKey === key) return;
    lastPageViewKey = key;
  }
  const event: AdminEvent = {
    id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    createdAt: new Date().toISOString(),
    ...meta,
  };
  try {
    window.localStorage.setItem(
      INSIGHTS_KEY,
      JSON.stringify([event, ...readInsightEvents()].slice(0, MAX_EVENTS)),
    );
  } catch {
    /* analytics must never break commerce */
  }
  send(event);
  window.dispatchEvent(new CustomEvent("crewww:insight", { detail: event }));
}

/** A quiet heartbeat lets the owner console show how many people are here. */
export function startHeartbeat() {
  if (!API_MODE || typeof window === "undefined") return () => undefined;
  // Only a tab the visitor can actually see counts as an audience. Background
  // tabs otherwise keep writing one row a minute for as long as they stay open,
  // which is most of the wall-clock time on a storefront and the largest avoidable
  // write load at scale.
  const beat = () => {
    if (document.visibilityState === "visible") trackEvent("heartbeat");
  };
  beat();
  const beats = window.setInterval(beat, 60_000);
  // Leaving (or switching away, which on a phone is often the last thing a
  // page hears) sends what is waiting.
  const onVisibility = () => {
    if (document.visibilityState === "visible") trackEvent("heartbeat");
    else sendWaiting();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", sendWaiting);
  return () => {
    window.clearInterval(beats);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", sendWaiting);
  };
}

export function clearInsightEvents() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(INSIGHTS_KEY);
  } catch {
    /* no-op */
  }
}
