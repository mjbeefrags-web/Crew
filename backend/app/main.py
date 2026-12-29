import logging
import os
import re
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from prometheus_fastapi_instrumentator import Instrumentator
from redis.asyncio import Redis

from app.analytics.queue import AnalyticsBatcher
from app.api import admin as admin_routes
from app.api import analytics, auth, catalog, commerce, oauth, profile, system, webhooks
from app.core.cache import ResponseCache
from app.core.config import Settings, get_settings
from app.core.errors import api_error
from app.db.session import SessionFactory
from app.integrations import discord
from app.integrations.email import build_email_provider
from app.integrations.outbox import OutboxWorker
from app.integrations.storage import LocalStorage, StorageError, build_storage
from app.maintenance import DailyCleanup

# A request this slow is worth a DevOps note even when it succeeds.
SLOW_ALERT_MS = 3000
# Ids in paths are folded, so /orders/<uuid> alerts once, not per order.
UPLOADED = re.compile(r"[0-9a-f]{32}\.(jpg|jpeg|png|webp)")
ID_IN_PATH = re.compile(r"/[0-9a-fA-F-]{8,}(?=/|$)")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("crewww.api")


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.redis = (
            Redis.from_url(config.redis_url, decode_responses=True) if config.redis_url else None
        )
        app.state.catalog_cache = ResponseCache(app.state.redis)
        await app.state.catalog_cache.start()
        # Analytics are written in batches off a bounded Redis list. With no
        # Redis the batcher stays disabled and ingestion writes inline.
        app.state.analytics = AnalyticsBatcher(
            app.state.redis,
            SessionFactory,
            batch_size=config.analytics_batch_size,
            flush_interval=config.analytics_flush_interval,
            write_at=config.analytics_write_at,
            max_wait=config.analytics_max_wait_seconds,
            queue_max=config.analytics_queue_max,
            dead_letter_max=config.analytics_dead_letter_max,
        )
        await app.state.analytics.start()
        logging.getLogger().setLevel(config.log_level)
        if app.state.redis is not None:
            try:
                # A deploy may have added pieces, and its answers may have new
                # fields: start from the database, not from the old copies.
                await app.state.catalog_cache.clear_prefix()
                async with SessionFactory() as session:
                    await catalog.warm_catalog(app, session)
                logger.info("catalog_warm_complete")
            except Exception:
                logger.warning("catalog_warm_failed", exc_info=True)
        live = config.app_env in {"staging", "production"}
        if config.email_mode == "smtp":
            app.state.outbox = OutboxWorker(
                app.state.session_factory, build_email_provider(config), config
            )
            app.state.outbox.start()
        elif live:
            logger.warning("email_is_off: no order, contact or reset email is being delivered")
        if live and isinstance(app.state.storage, LocalStorage):
            logger.warning("uploads_are_temporary: new product photos are lost on the next deploy")
        cleanup = DailyCleanup(config, app.state.session_factory, app.state.redis)
        if live:
            cleanup.start()
        logger.info(
            "application_start env=%s redis_configured=%s", config.app_env, bool(config.redis_url)
        )
        yield
        await cleanup.stop()
        if app.state.outbox is not None:
            await app.state.outbox.stop()
        await app.state.analytics.stop()
        await app.state.catalog_cache.close()
        if app.state.redis is not None:
            await app.state.redis.aclose()
        logger.info("application_stop")

    # Interactive API docs and the raw schema are a development aid, not a
    # production surface; disable them outside non-production environments.
    hide_docs = config.app_env == "production"
    app = FastAPI(
        title=config.app_name,
        version="0.1.0",
        debug=config.debug,
        lifespan=lifespan,
        docs_url=None if hide_docs else "/docs",
        redoc_url=None if hide_docs else "/redoc",
        openapi_url=None if hide_docs else "/openapi.json",
    )
    app.state.redis = None
    app.state.session_factory = SessionFactory
    app.state.outbox = None
    app.state.storage = build_storage(config)
    app.state.catalog_cache = ResponseCache(None)
    app.state.analytics = AnalyticsBatcher(None, SessionFactory)
    app.dependency_overrides[get_settings] = lambda: config
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Order-Key",
            "X-Request-ID",
        ],
    )

    def _devops_alert(request: Request, what: str, request_id: str, colour: int) -> None:
        # One message per kind of problem per route, at most every 10 minutes.
        route = ID_IN_PATH.sub("/:id", request.url.path)
        discord.notify(
            config,
            f"API: {what}",
            [f"`{request.method} {route}`", f"Request id `{request_id}`"],
            colour,
            channel="devops",
            once_per=f"{what.split(':')[0]}:{request.method}:{route}",
        )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or uuid4().hex
        request.state.request_id = request_id
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.exception(
                "request_failed method=%s path=%s request_id=%s",
                request.method,
                request.url.path,
                request_id,
            )
            _devops_alert(request, f"Crashed: {type(exc).__name__}", request_id, discord.RED)
            raise
        duration_ms = (time.perf_counter() - started) * 1000
        response.headers["X-Request-ID"] = request_id
        # Access logging must scale with incidents, not with traffic. Slow
        # requests and every failure stay at WARNING; ordinary successful reads
        # (the overwhelming majority of a storefront) log at DEBUG so a spike
        # does not fill the disk. No query string or header is ever logged.
        if response.status_code >= 500:
            _devops_alert(request, f"HTTP {response.status_code}", request_id, discord.RED)
        elif duration_ms >= SLOW_ALERT_MS:
            _devops_alert(request, f"Slow: {duration_ms:,.0f} ms", request_id, discord.AMBER)
        if duration_ms >= config.slow_request_ms or response.status_code >= 500:
            log = logger.warning
        elif response.status_code >= 400 or request.method != "GET":
            log = logger.info
        else:
            log = logger.debug
        log(
            "request method=%s path=%s status=%s duration_ms=%.1f request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
            request_id,
        )
        return response

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if "/auth/" in request.url.path or "/admin/" in request.url.path:
            cache_control = "no-store"
        elif request.method == "GET" and request.url.path.startswith(
            ("/api/v1/products", "/api/v1/categories", "/api/v1/collections")
        ):
            # Read-through cached in Redis; browsers may hold a short copy too.
            cache_control = "public, max-age=60, stale-while-revalidate=300"
        else:
            cache_control = "no-cache"
        response.headers.setdefault("Cache-Control", cache_control)
        if config.app_env == "production":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        del request
        errors = [
            {
                "loc": error.get("loc", []),
                "msg": error.get("msg", "Invalid value"),
                "type": error.get("type", "value_error"),
            }
            for error in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": errors})

    if isinstance(app.state.storage, LocalStorage):
        upload_dir = app.state.storage.directory
        upload_dir.mkdir(parents=True, exist_ok=True)
        app.mount("/api/uploads", StaticFiles(directory=upload_dir), name="uploads")
    else:

        @app.get("/api/uploads/{name}", include_in_schema=False)
        async def uploaded_photo(name: str) -> Response:
            # Only names the upload endpoint makes: never a way into the bucket.
            if not UPLOADED.fullmatch(name):
                raise api_error(404, "photo_not_found", "Photo not found.")
            try:
                content = await app.state.storage.read(name)
            except StorageError as exc:
                raise api_error(502, "photo_unavailable", "Photo unavailable.") from exc
            if content is None:
                raise api_error(404, "photo_not_found", "Photo not found.")
            media = {"png": "image/png", "webp": "image/webp"}.get(
                name.rsplit(".", 1)[1], "image/jpeg"
            )
            # Every upload gets a new name, so a copy never goes stale.
            return Response(
                content,
                media_type=media,
                headers={"Cache-Control": "public, max-age=31536000, immutable"},
            )

    app.include_router(system.router, prefix="/api")
    app.include_router(system.admin, dependencies=[])
    app.include_router(auth.router, prefix=config.api_v1_prefix)
    app.include_router(oauth.router, prefix=config.api_v1_prefix)
    app.include_router(catalog.router, prefix=config.api_v1_prefix)
    app.include_router(catalog.admin, prefix=config.api_v1_prefix)
    app.include_router(commerce.router, prefix=config.api_v1_prefix)
    app.include_router(profile.router, prefix=config.api_v1_prefix)
    app.include_router(webhooks.router, prefix=config.api_v1_prefix)
    app.include_router(admin_routes.router)
    app.include_router(analytics.public)
    app.include_router(analytics.admin)
    # The analytics writer is attached to app.state by the lifespan; expose its
    # counters on the owner status endpoint rather than a new public route.
    if os.getenv("ENABLE_METRICS") == "1":
        Instrumentator().instrument(app)

        @app.get("/metrics", include_in_schema=False)
        async def metrics_endpoint(
            request: Request, _: None = Depends(require_metrics_access)
        ) -> Response:
            del request
            return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)

    return app


async def require_metrics_access(
    request: Request, settings: Settings = Depends(get_settings)
) -> None:
    """Protect Prometheus /metrics.

    When metrics are enabled, a ``METRICS_TOKEN`` must be configured and
    scrapers must send `Authorization: Bearer <token>`. Without it the endpoint
    answers 403; a wrong/missing header answers 401. Keeps metrics off the
    public origin. Nothing is exposed when ``ENABLE_METRICS`` is not ``1``.
    """
    expected = settings.metrics_token.get_secret_value() if settings.metrics_token else ""
    if not expected:
        raise api_error(403, "metrics_disabled", "Metrics require METRICS_TOKEN to be set.")
    if request.headers.get("authorization", "") != f"Bearer {expected}":
        raise api_error(401, "metrics_unauthorized", "Invalid metrics token.")


app = create_app()
