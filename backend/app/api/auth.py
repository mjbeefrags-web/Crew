import logging
import secrets
from datetime import UTC, datetime, timedelta
from html import escape
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from redis.asyncio import Redis
from sqlalchemy import and_, delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import current_user, get_redis
from app.core.audit import record_audit, request_id_from
from app.core.config import Settings, get_settings
from app.core.security import (
    create_access_token,
    digest_token,
    hash_password,
    new_refresh_token,
    verify_password,
)
from app.db.session import get_session
from app.integrations.email import EmailMessage, EmailProvider, get_email_provider
from app.models import Cart, PasswordResetToken, RefreshSession, User
from app.schemas import (
    AuthOut,
    AuthSessionOut,
    LoginIn,
    PasswordResetConfirmIn,
    PasswordResetRequestedOut,
    PasswordResetRequestIn,
    RegisterIn,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["authentication"])
COOKIE_NAME = "crewww_refresh"
CART_COOKIE_NAME = "crewww_cart"
logger = logging.getLogger("crewww.auth")


async def attach_guest_cart(request: Request, user: User, session: AsyncSession) -> None:
    token = request.cookies.get(CART_COOKIE_NAME)
    if not token:
        return
    guest_cart = await session.scalar(
        select(Cart)
        .where(Cart.guest_token_hash == digest_token(token))
        .options(selectinload(Cart.items))
    )
    if guest_cart is None:
        return
    user_cart = await session.scalar(
        select(Cart).where(Cart.user_id == user.id).options(selectinload(Cart.items))
    )
    if user_cart is None:
        guest_cart.user_id = user.id
        guest_cart.guest_token_hash = None
        return
    for guest_item in guest_cart.items:
        user_item = next(
            (item for item in user_cart.items if item.variant_id == guest_item.variant_id), None
        )
        if user_item:
            user_item.quantity = min(20, user_item.quantity + guest_item.quantity)
        else:
            guest_item.cart = user_cart
    await session.delete(guest_cart)


def set_refresh_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path=f"{settings.api_v1_prefix}/auth",
    )


def client_ip(request: Request, settings: Settings) -> str:
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip() or "unknown"
        real_ip = request.headers.get("x-real-ip")
        if real_ip:
            return real_ip.strip() or "unknown"
    return request.client.host if request.client else "unknown"


def throttle_key(request: Request, settings: Settings, email: str) -> str:
    return f"auth:attempt:{client_ip(request, settings)}:{email}"


async def prune_refresh_sessions(session: AsyncSession, user_id: UUID | None = None) -> None:
    """Drop expired and long-revoked refresh sessions so the table stays bounded.

    One indexed DELETE. The previous version selected every session row for the
    user into Python and filtered there, so the work (and the memory) grew with
    a customer's sign-in history instead of staying constant.
    """
    now = datetime.now(UTC)
    revoked_cutoff = now - timedelta(days=1)
    conditions = [
        or_(
            RefreshSession.expires_at < now,
            and_(
                RefreshSession.revoked_at.is_not(None),
                RefreshSession.revoked_at < revoked_cutoff,
            ),
        )
    ]
    if user_id is not None:
        conditions.append(RefreshSession.user_id == user_id)
    # synchronize_session=False: the deleted rows are expired or long-revoked
    # sessions nobody is holding. Letting SQLAlchemy re-evaluate the predicate
    # in Python crashes on SQLite, where timestamps come back naive.
    await session.execute(
        delete(RefreshSession).where(*conditions), execution_options={"synchronize_session": False}
    )


async def reset_throttle(
    request: Request, redis: Redis | None, settings: Settings, email: str
) -> None:
    if redis is None:
        return
    try:
        await redis.delete(throttle_key(request, settings, email))
    except Exception:
        pass


async def throttle(request: Request, redis: Redis | None, settings: Settings, email: str) -> None:
    if redis is None:
        if settings.redis_required:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "rate_limit_unavailable",
                    "message": "Authentication is temporarily unavailable.",
                },
            )
        return
    key = throttle_key(request, settings, email)
    try:
        attempts = await redis.incr(key)
        if attempts == 1:
            await redis.expire(key, 300)
    except Exception as exc:
        if settings.redis_required:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "rate_limit_unavailable",
                    "message": "Authentication is temporarily unavailable.",
                },
            ) from exc
        return
    if attempts > 10:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "too_many_attempts",
                "message": "Too many sign-in attempts. Try again later.",
            },
        )


@router.post("/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterIn,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> AuthOut:
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
    )
    session.add(user)
    try:
        await session.flush()
        refresh = new_refresh_token()
        session.add(
            RefreshSession(
                user_id=user.id,
                token_hash=digest_token(refresh),
                expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
            )
        )
        await attach_guest_cart(request, user, session)
        await prune_refresh_sessions(session, user.id)
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "code": "email_in_use",
                "message": "An account with this email already exists.",
            },
        ) from exc
    set_refresh_cookie(response, refresh, settings)
    return AuthOut(
        access_token=create_access_token(user.id, user.role, settings),
        user=UserOut.model_validate(user),
    )


@router.post("/login", response_model=AuthOut)
async def login(
    request: Request,
    response: Response,
    payload: LoginIn,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
) -> AuthOut:
    await throttle(request, redis, settings, payload.email)
    user = await session.scalar(select(User).where(User.email == payload.email))
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        # Audit failed login (no password/email-secret leakage); never block 401.
        try:
            await record_audit(
                session,
                actor=user if user else None,
                action="auth.login_failed",
                resource="auth",
                outcome="denied",
                request_id=request_id_from(request.headers.get("x-request-id")),
            )
            await session.commit()
        except Exception:
            await session.rollback()
        raise HTTPException(
            status_code=401,
            detail={"code": "invalid_credentials", "message": "Email or password is incorrect."},
            headers={"WWW-Authenticate": "Bearer"},
        )
    refresh = new_refresh_token()
    session.add(
        RefreshSession(
            user_id=user.id,
            token_hash=digest_token(refresh),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
        )
    )
    await attach_guest_cart(request, user, session)
    await prune_refresh_sessions(session, user.id)
    await record_audit(
        session,
        actor=user,
        action="auth.login",
        resource="auth",
        request_id=request_id_from(request.headers.get("x-request-id")),
    )
    await session.commit()
    await reset_throttle(request, redis, settings, payload.email)
    set_refresh_cookie(response, refresh, settings)
    return AuthOut(
        access_token=create_access_token(user.id, user.role, settings),
        user=UserOut.model_validate(user),
    )


def verify_origin(request: Request, settings: Settings) -> None:
    origin = request.headers.get("origin")
    if origin and origin not in settings.allowed_origins:
        raise HTTPException(
            status_code=403,
            detail={"code": "origin_denied", "message": "Request origin is not allowed."},
        )


@router.post("/refresh", response_model=AuthOut)
async def refresh_access(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> AuthOut:
    verify_origin(request, settings)
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=401,
            detail={"code": "refresh_required", "message": "Sign in again to continue."},
        )
    stored = await session.scalar(
        select(RefreshSession).where(
            RefreshSession.token_hash == digest_token(token), RefreshSession.revoked_at.is_(None)
        )
    )
    if stored is None or stored.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        raise HTTPException(
            status_code=401,
            detail={"code": "refresh_invalid", "message": "Sign in again to continue."},
        )
    user = await session.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail={"code": "refresh_invalid", "message": "Sign in again to continue."},
        )
    stored.revoked_at = datetime.now(UTC)
    replacement = new_refresh_token()
    session.add(
        RefreshSession(
            user_id=user.id,
            token_hash=digest_token(replacement),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
        )
    )
    await prune_refresh_sessions(session, user.id)
    await session.commit()
    set_refresh_cookie(response, replacement, settings)
    return AuthOut(
        access_token=create_access_token(user.id, user.role, settings),
        user=UserOut.model_validate(user),
    )


@router.post("/session", response_model=AuthSessionOut)
async def inspect_session(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> AuthSessionOut:
    verify_origin(request, settings)
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return AuthSessionOut(authenticated=False)
    stored = await session.scalar(
        select(RefreshSession).where(
            RefreshSession.token_hash == digest_token(token),
            RefreshSession.revoked_at.is_(None),
        )
    )
    if stored is None or stored.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        response.delete_cookie(
            COOKIE_NAME,
            path=f"{settings.api_v1_prefix}/auth",
            secure=settings.cookie_secure,
            httponly=True,
            samesite="strict",
        )
        return AuthSessionOut(authenticated=False)
    user = await session.get(User, stored.user_id)
    if user is None or not user.is_active:
        response.delete_cookie(
            COOKIE_NAME,
            path=f"{settings.api_v1_prefix}/auth",
            secure=settings.cookie_secure,
            httponly=True,
            samesite="strict",
        )
        return AuthSessionOut(authenticated=False)
    # Inspection is read-only: rotating here made concurrent tabs invalidate
    # each other's refresh cookie. Rotation happens only on /auth/refresh.
    return AuthSessionOut(
        authenticated=True,
        access_token=create_access_token(user.id, user.role, settings),
        user=UserOut.model_validate(user),
    )


@router.post("/logout", status_code=204)
async def logout(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Response:
    verify_origin(request, settings)
    token = request.cookies.get(COOKIE_NAME)
    if token:
        stored = await session.scalar(
            select(RefreshSession).where(
                RefreshSession.token_hash == digest_token(token),
                RefreshSession.revoked_at.is_(None),
            )
        )
        if stored:
            stored.revoked_at = datetime.now(UTC)
            await prune_refresh_sessions(session, stored.user_id)
            await session.commit()
    response.delete_cookie(
        COOKIE_NAME,
        path=f"{settings.api_v1_prefix}/auth",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="strict",
    )
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(current_user)) -> UserOut:
    return UserOut.model_validate(user)


def password_reset_message(url: str, minutes: int) -> EmailMessage:
    text = (
        "Someone asked to reset the password for your CREW account.\n\n"
        f"Open this link within {minutes} minutes to choose a new password:\n\n"
        f"{url}\n\n"
        "If you didn't ask for this, ignore this email. Your password stays the same.\n"
    )
    safe_url = escape(url, quote=True)
    html = (
        "<p>Someone asked to reset the password for your CREW account.</p>"
        f"<p>Open this link within {minutes} minutes to choose a new password:</p>"
        f'<p><a href="{safe_url}">Choose a new password</a></p>'
        "<p>If you didn't ask for this, ignore this email. Your password stays the same.</p>"
    )
    return EmailMessage(subject="Reset your CREW password", text=text, html=html, action_url=url)


async def deliver_reset_email(
    provider: EmailProvider, recipient: str, message: EmailMessage
) -> None:
    """Runs after the response is sent, so timing never reveals whether an account exists."""
    try:
        await provider.send("password_reset", recipient, message)
    except Exception:
        logger.warning("password_reset_email_failed", exc_info=False)


@router.post(
    "/password-reset/request",
    response_model=PasswordResetRequestedOut,
    status_code=status.HTTP_202_ACCEPTED,
)
async def request_password_reset(
    request: Request,
    payload: PasswordResetRequestIn,
    background: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
    provider: EmailProvider = Depends(get_email_provider),
) -> PasswordResetRequestedOut:
    """Email a reset link if the address has an account. The answer is the same either way."""
    await throttle(request, redis, settings, f"reset:{payload.email}")
    user = await session.scalar(select(User).where(User.email == payload.email))
    if user is None or not user.is_active:
        return PasswordResetRequestedOut()
    now = datetime.now(UTC)
    # Only the newest link works.
    await session.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    token = secrets.token_urlsafe(32)
    session.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=digest_token(token),
            created_at=now,
            expires_at=now + timedelta(minutes=settings.password_reset_minutes),
        )
    )
    await record_audit(
        session,
        actor=user,
        action="auth.password_reset_requested",
        resource="auth",
        request_id=request_id_from(request.headers.get("x-request-id")),
    )
    await session.commit()
    url = f"{settings.post_login_origin}/reset-password?token={token}"
    background.add_task(
        deliver_reset_email,
        provider,
        user.email,
        password_reset_message(url, settings.password_reset_minutes),
    )
    return PasswordResetRequestedOut()


@router.post("/password-reset/confirm", status_code=status.HTTP_204_NO_CONTENT)
async def confirm_password_reset(
    request: Request,
    payload: PasswordResetConfirmIn,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    redis: Redis | None = Depends(get_redis),
) -> Response:
    """Set a new password from a valid link, then sign out every existing session."""
    await throttle(request, redis, settings, "reset-confirm")
    now = datetime.now(UTC)
    stored = await session.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == digest_token(payload.token),
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
    )
    user = await session.get(User, stored.user_id) if stored else None
    if stored is None or user is None or not user.is_active:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_reset_token",
                "message": "This reset link is invalid or has expired. Request a new one.",
            },
        )
    user.password_hash = hash_password(payload.password)
    await session.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    await session.execute(
        update(RefreshSession)
        .where(RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await record_audit(
        session,
        actor=user,
        action="auth.password_reset",
        resource="auth",
        request_id=request_id_from(request.headers.get("x-request-id")),
    )
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
