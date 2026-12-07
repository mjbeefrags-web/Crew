import { apiRequest } from "./apiClient";
import { API_BASE_URL } from "../config/runtime";
import { useAuthStore, type AuthUser } from "../state/authStore";

export type SocialProvider = { name: string; label: string };

type AuthResponse = {
  access_token: string;
  token_type: "bearer";
  user: AuthUser;
};
type AuthSession = {
  authenticated: boolean;
  access_token?: string | null;
  user?: AuthUser | null;
};

async function establish(
  path: string,
  values: Record<string, string>,
): Promise<AuthUser> {
  const response = await apiRequest<AuthResponse>(
    `/api/v1/auth/${path}`,
    { method: "POST", body: JSON.stringify(values) },
    false,
  );
  useAuthStore.getState().setSession(response.access_token, response.user);
  return response.user;
}

export type ProfileAddress = {
  id: string;
  label: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postal_code: string;
  country_code: string;
  is_default_shipping: boolean;
  is_default_billing: boolean;
  created_at: string;
  updated_at: string;
};

export type CustomerProfile = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  role: string;
  addresses: ProfileAddress[];
  default_shipping_address_id: string | null;
  default_billing_address_id: string | null;
};

export type AddressInput = Omit<
  ProfileAddress,
  "id" | "created_at" | "updated_at"
>;

export const apiAuthService = {
  login: (email: string, password: string) =>
    establish("login", { email, password }),
  register: (
    email: string,
    password: string,
    firstName: string,
    lastName: string,
  ) =>
    establish("register", {
      email,
      password,
      first_name: firstName,
      last_name: lastName,
    }),
  /** Always resolves the same way whether or not the address has an account. */
  async requestPasswordReset(email: string): Promise<void> {
    await apiRequest<{ status: string }>(
      "/api/v1/auth/password-reset/request",
      { method: "POST", body: JSON.stringify({ email }) },
      false,
    );
  },
  async confirmPasswordReset(token: string, password: string): Promise<void> {
    await apiRequest<void>(
      "/api/v1/auth/password-reset/confirm",
      { method: "POST", body: JSON.stringify({ token, password }) },
      false,
    );
  },
  async logout(): Promise<void> {
    try {
      await apiRequest<void>("/api/v1/auth/logout", { method: "POST" }, false);
    } finally {
      useAuthStore.getState().clearSession();
    }
  },
  /** Social providers the API has keys for; empty means the buttons stay hidden. */
  async socialProviders(): Promise<SocialProvider[]> {
    const body = await apiRequest<{ providers: SocialProvider[] }>(
      "/api/v1/auth/oauth/providers",
      {},
      false,
    );
    return body.providers ?? [];
  },
  oauthStartUrl: (provider: string) =>
    `${API_BASE_URL}/api/v1/auth/oauth/${encodeURIComponent(provider)}/start`,
  /** Trade the one-time callback code for a session (cross-site safe). */
  async exchangeOAuthCode(code: string): Promise<AuthUser> {
    const response = await apiRequest<AuthResponse>(
      "/api/v1/auth/oauth/exchange",
      { method: "POST", body: JSON.stringify({ code }) },
      false,
    );
    useAuthStore.getState().setSession(response.access_token, response.user);
    return response.user;
  },
  getProfile: () => apiRequest<CustomerProfile>("/api/v1/me/profile"),
  updateProfile: (values: {
    first_name?: string;
    last_name?: string;
    phone?: string;
  }) =>
    apiRequest<CustomerProfile>("/api/v1/me/profile", {
      method: "PATCH",
      body: JSON.stringify(values),
    }),
  createAddress: (values: AddressInput) =>
    apiRequest<CustomerProfile>("/api/v1/me/addresses", {
      method: "POST",
      body: JSON.stringify(values),
    }),
  updateAddress: (id: string, values: AddressInput) =>
    apiRequest<CustomerProfile>(`/api/v1/me/addresses/${id}`, {
      method: "PATCH",
      body: JSON.stringify(values),
    }),
  setDefaultAddress: (id: string, kind: "shipping" | "billing") =>
    apiRequest<CustomerProfile>(`/api/v1/me/addresses/${id}/default`, {
      method: "PATCH",
      body: JSON.stringify({ kind }),
    }),
  deleteAddress: (id: string) =>
    apiRequest<CustomerProfile>(`/api/v1/me/addresses/${id}`, {
      method: "DELETE",
    }),
  async currentUser(): Promise<AuthUser | null> {
    try {
      const session = await apiRequest<AuthSession>(
        "/api/v1/auth/session",
        { method: "POST" },
        false,
      );
      if (!session.authenticated || !session.access_token || !session.user) {
        useAuthStore.getState().clearSession();
        return null;
      }
      useAuthStore.getState().setSession(session.access_token, session.user);
      return session.user;
    } catch {
      return null;
    }
  },
};
