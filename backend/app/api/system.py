from datetime import UTC, datetime
from time import monotonic

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import admin_user, require_permission
from app.core.config import Settings, get_settings
from app.core.rbac import Permission
from app.db.session import get_session
from app.models import User

router = APIRouter(tags=["system"])
admin = APIRouter(prefix="/api/admin", tags=["administration"], dependencies=[Depends(admin_user)])
# Dependency checks cross the network twice. Cache a successful result briefly
# so health polls do not add a database and Redis round trip to every request.
READY_TTL_SECONDS = 5.0


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "healthy", "service": "crewww-api"}


@router.get("/ready")
async def ready(
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    checked_at: float = getattr(request.app.state, "ready_checked_at", 0.0)
    if monotonic() - checked_at < READY_TTL_SECONDS:
        return {"status": "ready"}
    try:
        await session.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "database_unavailable", "message": "Database readiness check failed."},
        ) from exc
    redis = getattr(request.app.state, "redis", None)
    if settings.redis_required and redis is None:
        raise HTTPException(
            status_code=503,
            detail={"code": "redis_unavailable", "message": "Redis readiness check failed."},
        )
    if redis is not None:
        try:
            await redis.ping()
        except Exception as exc:
            if settings.redis_required:
                raise HTTPException(
                    status_code=503,
                    detail={
                        "code": "redis_unavailable",
                        "message": "Redis readiness check failed.",
                    },
                ) from exc
    request.app.state.ready_checked_at = monotonic()
    return {"status": "ready"}


@admin.get("/system/status")
async def system_status(
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_permission(Permission.OPS_VIEW)),
) -> dict[str, object]:
    checked_at = datetime.now(UTC).isoformat()
    states: dict[str, dict[str, str]] = {}
    warnings: list[dict[str, str]] = []
    try:
        await session.execute(text("SELECT 1"))
        states["database"] = {"status": "healthy"}
    except Exception:
        states["database"] = {"status": "unavailable"}
        warnings.append(
            {"code": "DATABASE_UNAVAILABLE", "message": "Database connection check failed."}
        )
    redis = getattr(request.app.state, "redis", None)
    if not settings.redis_url:
        states["redis"] = {"status": "not_configured"}
        warnings.append(
            {
                "code": "REDIS_NOT_CONFIGURED",
                "message": "Redis is not configured for this environment.",
            }
        )
    elif redis is None:
        states["redis"] = {"status": "unavailable"}
        warnings.append({"code": "REDIS_UNAVAILABLE", "message": "Redis client is unavailable."})
    else:
        try:
            await redis.ping()
            states["redis"] = {"status": "healthy"}
        except Exception:
            states["redis"] = {"status": "unavailable"}
            warnings.append(
                {"code": "REDIS_UNAVAILABLE", "message": "Redis connection check failed."}
            )
    states["storage"] = {"status": "not_configured", "mode": "bundled_static_assets"}
    batcher = getattr(request.app.state, "analytics", None)
    analytics_state: dict[str, object] = {"status": "not_configured"}
    if batcher is not None:
        analytics_state = {
            "status": "healthy" if batcher.enabled else "inline",
            **(await batcher.stats()),
        }
        if batcher.enabled and (analytics_state.get("queue_depth") or 0) > 0:
            analytics_state["status"] = "draining"
    states["worker"] = analytics_state
    states["payment"] = {"status": "degraded", "mode": settings.payment_mode}
    states["email"] = {"status": "degraded", "mode": settings.email_mode}
    if settings.payment_mode == "mock":
        warnings.append(
            {
                "code": "PAYMENT_MOCK_MODE",
                "message": "Payment processing is simulated; no real payment provider is "
                "connected.",
            }
        )
    if settings.email_mode == "console":
        warnings.append(
            {
                "code": "EMAIL_CONSOLE_MODE",
                "message": "Email events use the local safe sink; messages are not delivered.",
            }
        )
    return {
        "environment": settings.app_env,
        "frontend_backend_connectivity": {"frontend": "connected", "backend": "healthy"},
        "services": states,
        "warnings": warnings,
        "checked_at": checked_at,
    }
