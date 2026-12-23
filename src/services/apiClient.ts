import { API_BASE_URL } from "../config/runtime";
import { useAuthStore, type AuthUser } from "../state/authStore";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = "api_error",
    /** Everything the API said about it, e.g. the new total. */
    readonly detail: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** No answer at all (offline, DNS, a dropped connection). Status 0. */
export const OFFLINE = "offline";

let refreshFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshFlight) return refreshFlight;
  refreshFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        useAuthStore.getState().clearSession();
        return false;
      }
      const body = (await response.json()) as {
        access_token: string;
        user: AuthUser;
      };
      useAuthStore.getState().setSession(body.access_token, body.user);
      return true;
    } catch {
      useAuthStore.getState().clearSession();
      return false;
    } finally {
      refreshFlight = null;
    }
  })();
  return refreshFlight;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const token = useAuthStore.getState().accessToken;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch (cause) {
    // The browser's own words ("Failed to fetch") mean nothing to a shopper.
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw cause;
    throw new ApiError(
      "We couldn’t reach the shop. Check your connection and try again.",
      0,
      OFFLINE,
    );
  }
  if (response.status === 401 && retry && !path.includes("/auth/")) {
    // Once more with a renewed session, or as a guest if it has ended (pages
    // that need an account answer 401 again).
    if ((await refreshSession()) || token)
      return apiRequest<T>(path, init, false);
  }
  if (!response.ok) {
    let message = "The request could not be completed.";
    let code = "api_error";
    let detail: Record<string, unknown> = {};
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (
        typeof body.detail === "object" &&
        body.detail &&
        "message" in body.detail
      ) {
        detail = body.detail as Record<string, unknown>;
        message = String(body.detail.message);
        code = "code" in body.detail ? String(body.detail.code) : code;
      } else if (typeof body.detail === "string") {
        message = body.detail;
      } else if (Array.isArray(body.detail)) {
        const issue = body.detail[0] as { msg?: unknown } | undefined;
        if (typeof issue?.msg === "string") message = issue.msg;
      }
    } catch {
      /* retain generic response */
    }
    throw new ApiError(message, response.status, code, detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export { refreshSession };
