"""Social sign-in providers (Google, Facebook, Instagram).

A provider is only active when both its client id and client secret are set,
so the storefront can ship the feature without credentials and turn it on with
environment variables alone.

Authorization uses a signed, short-lived state token bound to an httpOnly
cookie, so no server-side state store is required (Redis stays optional in this
project).

Instagram note: the Instagram Basic Display API was retired in December 2024.
"Instagram Login" only authenticates Instagram *professional* accounts and
returns no email address, so those accounts are created with a reserved
``@instagram.invalid`` address until the customer adds a real one.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

import httpx
import jwt

from app.core.config import Settings


class OAuthError(Exception):
    """A safe, user-facing social sign-in failure."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class ProviderSpec:
    name: str
    label: str
    authorize_url: str
    token_url: str
    userinfo_url: str
    scope: str
    userinfo_style: str = "bearer"  # "bearer" | "query"
    authorize_extra: dict[str, str] = field(default_factory=dict)


PROVIDERS: dict[str, ProviderSpec] = {
    "google": ProviderSpec(
        name="google",
        label="Google",
        authorize_url="https://accounts.google.com/o/oauth2/v2/auth",
        token_url="https://oauth2.googleapis.com/token",
        userinfo_url="https://openidconnect.googleapis.com/v1/userinfo",
        scope="openid email profile",
        authorize_extra={"access_type": "online", "prompt": "select_account"},
    ),
    "facebook": ProviderSpec(
        name="facebook",
        label="Facebook",
        authorize_url="https://www.facebook.com/v21.0/dialog/oauth",
        token_url="https://graph.facebook.com/v21.0/oauth/access_token",
        userinfo_url="https://graph.facebook.com/v21.0/me?fields=id,name,email",
        scope="email,public_profile",
    ),
    "instagram": ProviderSpec(
        name="instagram",
        label="Instagram",
        authorize_url="https://www.instagram.com/oauth/authorize",
        token_url="https://api.instagram.com/oauth/access_token",
        userinfo_url="https://graph.instagram.com/me?fields=user_id,username,name",
        scope="instagram_business_basic",
        userinfo_style="query",
    ),
}

STATE_TTL_SECONDS = 600
EXCHANGE_TTL_SECONDS = 90
STATE_COOKIE = "crewww_oauth_state"


@dataclass(frozen=True)
class Identity:
    subject: str
    email: str | None
    email_verified: bool
    first_name: str
    last_name: str


def provider_credentials(settings: Settings, name: str) -> tuple[str, str] | None:
    """Return (client_id, client_secret) only when the provider is configured."""
    if name not in PROVIDERS:
        return None
    client_id = getattr(settings, f"{name}_oauth_client_id", "") or ""
    secret = getattr(settings, f"{name}_oauth_client_secret", None)
    secret_value = secret.get_secret_value() if hasattr(secret, "get_secret_value") else secret
    if not client_id or not secret_value:
        return None
    return client_id, str(secret_value)


def configured_providers(settings: Settings) -> dict[str, ProviderSpec]:
    return {name: spec for name, spec in PROVIDERS.items() if provider_credentials(settings, name)}


def redirect_uri(settings: Settings, name: str, request_base: str) -> str:
    base = (settings.oauth_redirect_base or request_base).rstrip("/")
    return f"{base}{settings.api_v1_prefix}/auth/oauth/{name}/callback"


def authorize_url(spec: ProviderSpec, client_id: str, callback: str, state: str) -> str:
    params = {
        "client_id": client_id,
        "redirect_uri": callback,
        "response_type": "code",
        "scope": spec.scope,
        "state": state,
        **spec.authorize_extra,
    }
    return f"{spec.authorize_url}?{urlencode(params)}"


def issue_state(settings: Settings, provider: str) -> tuple[str, str]:
    """Return (signed state token, nonce) for one authorization attempt."""
    nonce = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": nonce,
            "provider": provider,
            "type": "oauth_state",
            "iss": settings.jwt_issuer,
            "iat": now,
            "exp": now + timedelta(seconds=STATE_TTL_SECONDS),
        },
        settings.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
    return token, nonce


def verify_state(settings: Settings, token: str | None, provider: str) -> str:
    """Validate the signed state and return its nonce."""
    if not token:
        raise OAuthError("state_missing")
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            issuer=settings.jwt_issuer,
        )
    except jwt.PyJWTError as exc:
        raise OAuthError("state_invalid") from exc
    if payload.get("type") != "oauth_state" or payload.get("provider") != provider:
        raise OAuthError("state_invalid")
    nonce = payload.get("sub")
    if not isinstance(nonce, str) or not nonce:
        raise OAuthError("state_invalid")
    return nonce


async def exchange_code(
    spec: ProviderSpec, client_id: str, client_secret: str, callback: str, code: str
) -> str:
    data = {
        "client_id": client_id,
        "client_secret": client_secret,
        "grant_type": "authorization_code",
        "redirect_uri": callback,
        "code": code,
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                spec.token_url, data=data, headers={"Accept": "application/json"}
            )
    except httpx.HTTPError as exc:
        raise OAuthError("provider_unreachable") from exc
    if response.status_code >= 400:
        raise OAuthError("token_exchange_failed")
    try:
        payload = response.json()
    except ValueError as exc:
        raise OAuthError("token_exchange_failed") from exc
    access_token = payload.get("access_token") if isinstance(payload, dict) else None
    if not isinstance(access_token, str) or not access_token:
        raise OAuthError("token_missing")
    return access_token


async def fetch_identity(spec: ProviderSpec, access_token: str) -> Identity:
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            if spec.userinfo_style == "query":
                response = await client.get(
                    spec.userinfo_url, params={"access_token": access_token}
                )
            else:
                response = await client.get(
                    spec.userinfo_url, headers={"Authorization": f"Bearer {access_token}"}
                )
    except httpx.HTTPError as exc:
        raise OAuthError("provider_unreachable") from exc
    if response.status_code >= 400:
        raise OAuthError("profile_unavailable")
    try:
        payload = response.json()
    except ValueError as exc:
        raise OAuthError("profile_unavailable") from exc
    if not isinstance(payload, dict):
        raise OAuthError("profile_unavailable")
    # Instagram wraps some responses in a single-item `data` array.
    if isinstance(payload.get("data"), list) and payload["data"]:
        first = payload["data"][0]
        if isinstance(first, dict):
            payload = first
    return build_identity(spec.name, payload)


def build_identity(provider: str, payload: dict) -> Identity:
    if provider == "google":
        subject = str(payload.get("sub") or "")
        email = payload.get("email")
        return Identity(
            subject=subject,
            email=str(email).strip().lower() if email else None,
            email_verified=payload.get("email_verified") is True,
            first_name=str(payload.get("given_name") or "").strip()[:100],
            last_name=str(payload.get("family_name") or "").strip()[:100],
        )
    if provider == "facebook":
        subject = str(payload.get("id") or "")
        email = payload.get("email")
        first, _, last = str(payload.get("name") or "").partition(" ")
        return Identity(
            subject=subject,
            email=str(email).strip().lower() if email else None,
            email_verified=bool(email),
            first_name=first.strip()[:100],
            last_name=last.strip()[:100],
        )
    if provider == "instagram":
        subject = str(payload.get("user_id") or payload.get("id") or "")
        username = str(payload.get("username") or "").strip()
        display = str(payload.get("name") or username).strip()
        first, _, last = display.partition(" ")
        if not username and subject:
            username = f"ig-{subject[-8:]}"
        return Identity(
            subject=subject,
            email=None,
            email_verified=False,
            first_name=(first or username)[:100],
            last_name=last.strip()[:100],
            # username is carried in first_name when no display name exists.
        )
    raise OAuthError("provider_unknown")


def issue_exchange_code(settings: Settings, user_id: object, session_id: object) -> str:
    """Short-lived, single-use handoff from the API callback to the SPA.

    The frontend may live on a different site than the API (Cloudflare +
    Railway), where a SameSite=Strict refresh cookie is not sent. The code is
    exchanged once for an access token; replay fails because the refresh
    session it names is revoked on first use.
    """
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": str(user_id),
            "sid": str(session_id),
            "type": "oauth_exchange",
            "iss": settings.jwt_issuer,
            "iat": now,
            "exp": now + timedelta(seconds=EXCHANGE_TTL_SECONDS),
        },
        settings.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )


def verify_exchange_code(settings: Settings, token: str) -> tuple[str, str]:
    """Return (user_id, refresh_session_id) or raise OAuthError."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            issuer=settings.jwt_issuer,
        )
    except jwt.PyJWTError as exc:
        raise OAuthError("exchange_invalid") from exc
    if payload.get("type") != "oauth_exchange":
        raise OAuthError("exchange_invalid")
    user_id = payload.get("sub")
    session_id = payload.get("sid")
    if not isinstance(user_id, str) or not isinstance(session_id, str):
        raise OAuthError("exchange_invalid")
    return user_id, session_id


def placeholder_email(provider: str, identity: Identity) -> str:
    """Reserved, non-deliverable address for providers that return no email."""
    local = (
        "".join(
            character if character.isalnum() else "-"
            for character in (identity.first_name or identity.subject).lower()
        ).strip("-")
        or "member"
    )
    suffix = identity.subject[-8:] or secrets.token_hex(4)
    return f"{local}-{suffix}@{provider}.invalid"
