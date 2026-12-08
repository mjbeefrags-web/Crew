import { useAuthStore, type AuthUser } from "../../state/authStore";

/**
 * Sign-in for the preview build (mock data mode, no account service).
 *
 * The auth store is the one source of truth for "who is signed in" in both
 * modes: in API mode the API session fills it, here a preview session kept in
 * localStorage does. The header, account pages and checkout read only the
 * store. Nothing here calls the API, and every API-only feature already
 * checks API_MODE before using the user.
 */
export const PREVIEW_KEY = "crewww-demo-session";
const PREVIEW_TOKEN = "preview";

function previewUser(email: string): AuthUser {
  return {
    id: `preview:${email}`,
    email,
    first_name: "",
    last_name: "",
    role: "customer",
    is_active: true,
  };
}

export function startPreviewSession(email: string) {
  try {
    window.localStorage.setItem(
      PREVIEW_KEY,
      JSON.stringify({ email, previewOnly: true }),
    );
  } catch {
    /* the session still lasts for this visit */
  }
  useAuthStore.getState().setSession(PREVIEW_TOKEN, previewUser(email));
}

export function endPreviewSession() {
  try {
    window.localStorage.removeItem(PREVIEW_KEY);
  } catch {
    /* nothing stored */
  }
  useAuthStore.getState().clearSession();
}

/** On load: restore a stored preview session, and mark the session known. */
export function restorePreviewSession() {
  let email: string | undefined;
  try {
    email = (
      JSON.parse(window.localStorage.getItem(PREVIEW_KEY) ?? "null") as {
        email?: string;
      } | null
    )?.email;
  } catch {
    email = undefined;
  }
  if (email)
    useAuthStore.getState().setSession(PREVIEW_TOKEN, previewUser(email));
  else useAuthStore.getState().setInitialized();
}
