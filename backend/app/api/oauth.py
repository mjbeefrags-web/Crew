"""Social sign-in routes: Google, Facebook and Instagram.

Only providers with a configured client id + secret are advertised, so the
storefront hides the rest. Tokens from the provider are used once to read a
profile and never stored.
"""

import hmac
import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import attach_guest_cart, prune_refresh_sessions, set_refresh_cookie
from app.core.audit import record_audit, request_id_from
from app.core.config import Settings, get_settings
from app.core.oauth import (
    STATE_COOKIE,
    Identity,
    OAuthError,
    authorize_url,
    configured_providers,
    exchange_code,
    fetch_identity,
    issue_exchange_code,
    issue_state,
    placeholder_email,
    provider_credentials,
    redirect_uri,
    verify_exchange_code,
    verify_state,
)
from app.core.security import (
    create_access_token,
    digest_token,
    hash_password,
    new_refresh_token,
)
from app.db.session import get_session
from app.models import RefreshSession, SocialAccount, User
from app.schemas import (
    AuthOut,
    OAuthExchangeIn,
    OAuthProviderOut,
    OAuthProvidersOut,
    UserOut,
)

router = APIRouter(prefix="/auth/oauth", tags=["authentication"])


def state_cookie_path(settings: Settings) -> str:
    return f"{settings.api_v1_prefix}/auth/oauth"


@router.get("/providers", response_model=OAuthProvidersOut)
async def list_providers(settings: Settings = Depends(get_settings)) -> OAuthProvidersOut:
    """Public: which social buttons the storefront should render."""
    return OAuthProvidersOut(
        providers=[
            OAuthProviderOut(name=spec.name, label=spec.label)
            for spec in configured_providers(settings).values()
        ]
    )


@router.get("/{provider}/start")
async def start(
    provider: str,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    spec = configured_providers(settings).get(provider)
    credentials = provider_credentials(settings, provider)
    if spec is None or credentials is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "oauth_provider_unavailable",
                "message": "This sign-in provider is not configured.",
            },
        )
    state, nonce = issue_state(settings, provider)
    callback = redirect_uri(settings, provider, str(request.base_url))
    response = RedirectResponse(
        authorize_url(spec, credentials[0], callback, state), status_code=307
    )
    response.set_cookie(
        STATE_COOKIE,
        nonce,
        max_age=600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=state_cookie_path(settings),
    )
    return response


async def resolve_social_user(
    session: AsyncSession, provider: str, identity: Identity
) -> User | None:
    """Find or create the local account behind a provider identity."""
    if not identity.subject:
        raise OAuthError("profile_incomplete")
    account = await session.scalar(
        select(SocialAccount).where(
            SocialAccount.provider == provider, SocialAccount.subject == identity.subject
        )
    )
    if account is not None:
        user = await session.get(User, account.user_id)
        return user if user is not None and user.is_active else None
    email = identity.email or placeholder_email(provider, identity)
    user = await session.scalar(select(User).where(User.email == email))
    if user is not None and not user.is_active:
        return None
    if user is None:
        user = User(
            email=email,
            # Social accounts hold an unusable password hash: sign-in happens
            # through the provider, and no password reset exists yet.
            password_hash=hash_password(secrets.token_urlsafe(32)),
            first_name=identity.first_name,
            last_name=identity.last_name,
            email_verified=identity.email_verified,
        )
        session.add(user)
        await session.flush()
    session.add(
        SocialAccount(
            user_id=user.id,
            provider=provider,
            subject=identity.subject,
            email=email,
        )
    )
    return user


def unauthorized(reason: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={"code": reason, "message": "Sign in again to continue."},
    )


@router.post("/exchange", response_model=AuthOut)
async def exchange_handoff(
    payload: OAuthExchangeIn,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> AuthOut:
    """Trade the one-time callback code for a session, once.

    The callback's refresh session is revoked here, so a replayed code finds no
    usable session. This is what lets a cross-site SPA finish social sign-in
    even though the refresh cookie is SameSite=Strict.
    """
    try:
        user_id, session_id = verify_exchange_code(settings, payload.code)
        stored = await session.scalar(
            select(RefreshSession).where(
                RefreshSession.id == UUID(session_id),
                RefreshSession.user_id == UUID(user_id),
                RefreshSession.revoked_at.is_(None),
            )
        )
    except (OAuthError, ValueError) as exc:
        raise unauthorized("exchange_invalid") from exc
    if stored is None or stored.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        raise unauthorized("exchange_expired")
    user = await session.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise unauthorized("account_disabled")
    stored.revoked_at = datetime.now(UTC)
    refresh = new_refresh_token()
    session.add(
        RefreshSession(
            user_id=user.id,
            token_hash=digest_token(refresh),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
        )
    )
    await prune_refresh_sessions(session, user.id)
    await session.commit()
    set_refresh_cookie(response, refresh, settings)
    return AuthOut(
        access_token=create_access_token(user.id, user.role, settings),
        user=UserOut.model_validate(user),
    )


@router.get("/{provider}/callback")
async def callback(
    provider: str,
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    def landing(status: str, reason: str = "", code_value: str = "") -> RedirectResponse:
        query = f"status={status}" + (f"&reason={quote(reason)}" if reason else "")
        if code_value:
            query += f"&code={quote(code_value)}"
        return RedirectResponse(
            f"{settings.post_login_origin}/auth/callback?{query}", status_code=303
        )

    spec = configured_providers(settings).get(provider)
    credentials = provider_credentials(settings, provider)
    if spec is None or credentials is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "oauth_provider_unavailable",
                "message": "This sign-in provider is not configured.",
            },
        )
    if error:
        return landing("error", "access_denied")
    if not code:
        return landing("error", "code_missing")

    try:
        nonce = verify_state(settings, state, provider)
        cookie_nonce = request.cookies.get(STATE_COOKIE) or ""
        if not hmac.compare_digest(nonce, cookie_nonce):
            raise OAuthError("state_mismatch")
        callback_url = redirect_uri(settings, provider, str(request.base_url))
        access_token = await exchange_code(spec, *credentials, callback_url, code)
        identity = await fetch_identity(spec, access_token)
        user = await resolve_social_user(session, provider, identity)
    except OAuthError as exc:
        await session.rollback()
        return landing("error", exc.reason)

    if user is None:
        await session.rollback()
        return landing("error", "account_disabled")

    refresh = new_refresh_token()
    refresh_session = RefreshSession(
        user_id=user.id,
        token_hash=digest_token(refresh),
        expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
    )
    session.add(refresh_session)
    await session.flush()
    await attach_guest_cart(request, user, session)
    await prune_refresh_sessions(session, user.id)
    await record_audit(
        session,
        actor=user,
        action="auth.oauth_login",
        resource="auth",
        request_id=request_id_from(request.headers.get("x-request-id")),
        metadata={"provider": provider},
    )
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        return landing("error", "account_conflict")

    handoff = issue_exchange_code(settings, user.id, refresh_session.id)
    response = landing("ok", code_value=handoff)
    set_refresh_cookie(response, refresh, settings)
    response.delete_cookie(STATE_COOKIE, path=state_cookie_path(settings))
    return response
