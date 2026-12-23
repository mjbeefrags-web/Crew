from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.core.rbac import Permission, has_permission, is_admin_role
from app.core.security import decode_access_token
from app.db.session import get_session
from app.models import User

bearer = HTTPBearer(auto_error=False)

# The FastAPI docs recommend `Annotated` for every parameter and dependency:
# the signature keeps working when called directly, and the aliases are reused
# across routers instead of repeating `Depends(...)` defaults.
SessionDep = Annotated[AsyncSession, Depends(get_session)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
BearerCredentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


async def current_user(
    credentials: BearerCredentials,
    session: SessionDep,
    settings: SettingsDep,
) -> User:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "auth_required", "message": "Sign in to continue."},
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_access_token(credentials.credentials, settings)
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        user_id = UUID(str(payload["sub"]))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "invalid_token",
                "message": "Your session is invalid or expired.",
            },
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    user = await session.scalar(select(User).where(User.id == user_id, User.is_active.is_(True)))
    if user is None:
        raise api_error(
            status.HTTP_401_UNAUTHORIZED, "inactive_user", "This account is unavailable."
        )
    return user


CurrentUser = Annotated[User, Depends(current_user)]


async def admin_user(user: CurrentUser) -> User:
    """Any active admin role. Backward compatible with role="admin"."""
    if not is_admin_role(user.role):
        raise api_error(
            status.HTTP_403_FORBIDDEN, "admin_required", "Administrator access is required."
        )
    return user


AdminUser = Annotated[User, Depends(admin_user)]


def require_permission(permission: Permission):
    """FastAPI dependency: deny-by-default granular backend authorization."""

    async def checker(user: CurrentUser, session: SessionDep) -> User:
        if not is_admin_role(user.role) or not has_permission(user.role, permission):
            # Best-effort audit of failed authorization; never blocks the 403.
            try:
                from app.core.audit import record_audit

                await record_audit(
                    session,
                    actor=user,
                    action="authorization.denied",
                    resource=permission.value,
                    outcome="denied",
                    metadata={"required_permission": permission.value},
                )
                await session.commit()
            except Exception:
                await session.rollback()
            raise api_error(
                status.HTTP_403_FORBIDDEN,
                "permission_denied",
                "You do not have permission to perform this action.",
            )
        return user

    return checker


async def optional_user(
    credentials: BearerCredentials,
    session: SessionDep,
    settings: SettingsDep,
) -> User | None:
    if credentials is None:
        return None
    try:
        payload = decode_access_token(credentials.credentials, settings)
        if payload.get("type") != "access":
            return None
        user_id = UUID(str(payload["sub"]))
    except Exception:
        return None
    return await session.scalar(select(User).where(User.id == user_id, User.is_active.is_(True)))


OptionalUser = Annotated[User | None, Depends(optional_user)]


def get_redis(request: Request) -> Redis | None:
    """The shared async Redis client, or None when caching is not configured."""
    return getattr(request.app.state, "redis", None)


RedisDep = Annotated[Redis | None, Depends(get_redis)]

__all__ = [
    "AdminUser",
    "BearerCredentials",
    "CurrentUser",
    "OptionalUser",
    "RedisDep",
    "SessionDep",
    "SettingsDep",
    "admin_user",
    "bearer",
    "current_user",
    "get_redis",
    "optional_user",
    "require_permission",
]


async def shopper(
    request: Request,
    user: Annotated[User | None, Depends(optional_user)],
) -> User | None:
    """The signed-in customer, or None for a guest.

    An expired sign-in is neither: treating it as a guest would put a
    customer's cart or order outside their account. It answers 401, and the
    storefront renews the session and repeats the request.
    """
    if user is None and request.headers.get("authorization"):
        raise api_error(
            status.HTTP_401_UNAUTHORIZED, "invalid_token", "Your session is invalid or expired."
        )
    return user
