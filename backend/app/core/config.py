from functools import lru_cache
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Crewww API"
    app_env: Literal["local", "docker", "staging", "production"] = "local"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    database_url: str = "sqlite+aiosqlite:///./crewww-dev.db"
    # Neon writes the pooled URL to DATABASE_URL and the direct URL to
    # DATABASE_URL_UNPOOLED. Migrations use the direct connection.
    database_url_unpooled: str = ""
    db_pool_size: int = Field(default=10, ge=1, le=100)
    db_max_overflow: int = Field(default=20, ge=0, le=200)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60)
    db_pool_timeout_seconds: int = Field(default=30, ge=1)
    db_echo: bool = False
    # Request logging. Successful fast reads log at DEBUG so a traffic spike
    # does not turn every catalog hit into a log line; slow requests and
    # failures stay visible at WARNING/ERROR.
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    slow_request_ms: int = Field(default=500, ge=1)
    # Retention windows in days, enforced by `python -m app.maintenance`.
    # Orders, payments and inventory adjustments are never purged here: they
    # are financial and fulfilment records, not logs.
    analytics_retention_days: int = Field(default=180, ge=1)
    guest_cart_retention_days: int = Field(default=30, ge=1)
    contact_retention_days: int = Field(default=365, ge=1)
    audit_log_retention_days: int = Field(default=730, ge=30)
    outbox_retention_days: int = Field(default=30, ge=1)
    # The daily clean-up inside the API (staging and production only):
    # `dry-run` counts and logs what it would delete, `on` deletes it.
    maintenance_schedule: Literal["off", "dry-run", "on"] = "dry-run"
    maintenance_batch_size: int = Field(default=2000, ge=100, le=50000)
    maintenance_max_batches: int = Field(default=50, ge=1, le=1000)
    # Batched analytics ingestion over a bounded Redis list. See
    # app/analytics/queue.py for the failure and shutdown behaviour.
    analytics_batch_size: int = Field(default=200, ge=1, le=2000)
    analytics_flush_interval: float = Field(default=5.0, gt=0, le=60)
    # Events wait in Redis until there are this many, or the first has waited
    # this long. Every write wakes the database, and Neon's free plan has 400
    # hours of it a month; a write every few seconds would use them all. The
    # owner's analytics pages write what is waiting before they read.
    analytics_write_at: int = Field(default=5000, ge=1)
    analytics_max_wait_seconds: float = Field(default=900.0, ge=0)
    analytics_queue_max: int = Field(default=20000, ge=100)
    analytics_dead_letter_max: int = Field(default=2000, ge=100)
    redis_url: str = ""
    redis_required: bool = False
    jwt_secret: SecretStr = SecretStr("local-development-secret-change-before-production")
    jwt_issuer: str = "crewww-api"
    access_token_minutes: int = Field(default=10, ge=2, le=60)
    refresh_token_days: int = Field(default=14, ge=1, le=60)
    frontend_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cookie_secure: bool = False
    # Trust X-Forwarded-For / X-Real-IP for rate limiting when the API sits
    # behind our own Nginx or a known edge proxy. Never enable for a directly
    # exposed API, where clients could spoof the header.
    trust_proxy_headers: bool = False
    # How many proxies append to X-Forwarded-For in front of the API (an edge
    # and a load balancer would be 2). The client address is read that many
    # entries from the right, so a forged value on the left is ignored.
    trusted_proxy_hops: int = Field(default=1, ge=1, le=5)
    # Shared with the storefront Worker (worker/index.js, EDGE_PROXY_SECRET).
    # A request carrying it came through the Worker, so its X-Edge-Client-IP
    # is the shopper's real address; without it that header is ignored.
    edge_proxy_secret: SecretStr | None = None
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: SecretStr | None = None
    payment_mode: Literal["mock"] = "mock"
    # `console` records events locally and delivers nothing. `smtp` sends real
    # mail; for Gmail use smtp.gmail.com:587 with a Google app password (the
    # account needs 2-Step Verification). Credentials come from the
    # environment only and are never committed.
    email_mode: Literal["console", "smtp"] = "console"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str = ""
    smtp_password: SecretStr | None = None
    smtp_timeout_seconds: float = Field(default=15.0, gt=0, le=120)
    email_from: str = ""
    email_from_name: str = "CREW"
    # Who hears about new orders and contact messages by email. Empty: the
    # shop's own sending address.
    owner_alert_email: str = ""
    # Lifetime of a password reset link.
    password_reset_minutes: int = Field(default=60, ge=10, le=24 * 60)
    # Protect Prometheus /metrics when ENABLE_METRICS=1. Required: without it
    # /metrics answers 403; scrapers must send `Authorization: Bearer <token>`.
    metrics_token: SecretStr | None = None
    # Optional advisor. `local` needs no keys and is the safe default; `openai`
    # uses any OpenAI-compatible chat completions endpoint when configured.
    ai_provider: Literal["local", "openai"] = "local"
    ai_api_url: str = ""
    ai_api_key: SecretStr | None = None
    ai_model: str = "gpt-4o-mini"
    # Freebuff Developer API (OpenAI-compatible Chat Completions). Server-side
    # only, passed to the OpenAI SDK explicitly: never read from OPENAI_API_KEY
    # and never exposed to browser code. Empty key keeps the local advisor.
    freebuff_api_key: SecretStr | None = None
    freebuff_base_url: str = "https://freebuff.com/api/v1/paid"
    freebuff_model: str = "deepseek-v4.1-flash"
    # Social sign-in. A provider is only offered by the API when both its
    # client id and secret are set; leave them empty to ship without keys.
    oauth_redirect_base: str = ""
    oauth_success_origin: str = ""
    google_oauth_client_id: str = ""
    google_oauth_client_secret: SecretStr | None = None
    facebook_oauth_client_id: str = ""
    facebook_oauth_client_secret: SecretStr | None = None
    instagram_oauth_client_id: str = ""
    instagram_oauth_client_secret: SecretStr | None = None
    # Uploaded product photos (integrations/storage.py). Set all of them to keep
    # photos in a private S3-compatible bucket; without them they are written to
    # UPLOAD_DIR, which does not survive a deploy on Railway.
    storage_endpoint: str = ""
    storage_bucket: str = ""
    storage_region: str = "auto"
    storage_access_key_id: str = ""
    storage_secret_access_key: SecretStr | None = None
    # Discord (integrations/discord.py): business and DevOps channels; the
    # plain URL is the fallback for both. Each can be a Discord channel
    # webhook or the monitoring bot server's ingest URL (same message format).
    discord_webhook_url: SecretStr | None = None
    discord_business_webhook_url: SecretStr | None = None
    discord_devops_webhook_url: SecretStr | None = None
    # Bosta courier. Off until an API key is set; the webhook secret must
    # match the one entered in Bosta's dashboard.
    bosta_api_key: SecretStr | None = None
    bosta_api_url: str = "https://app.bosta.co/api/v2"
    bosta_webhook_secret: SecretStr | None = None

    @field_validator("database_url", "database_url_unpooled", mode="before")
    @classmethod
    def normalize_asyncpg_url(cls, value: str | None) -> str | None:
        """Accept Neon's postgres:// strings with SQLAlchemy's asyncpg driver."""
        if not value:
            return value
        for scheme in ("postgres://", "postgresql://"):
            if value.startswith(scheme):
                value = f"postgresql+asyncpg://{value[len(scheme) :]}"
                break
        parsed = urlparse(value)
        if parsed.scheme == "postgresql+asyncpg" and parsed.query:
            # Neon's libpq-style params need translating for asyncpg:
            # channel_binding is unsupported; sslmode becomes ssl.
            query: list[tuple[str, str]] = []
            for key, val in parse_qsl(parsed.query, keep_blank_values=True):
                if key == "channel_binding":
                    continue
                if key == "sslmode":
                    key = "ssl"
                query.append((key, val))
            value = urlunparse(parsed._replace(query=urlencode(query)))
        return value

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]

    @property
    def configured_oauth_providers(self) -> list[str]:
        names: list[str] = []
        for name in ("google", "facebook", "instagram"):
            secret = getattr(self, f"{name}_oauth_client_secret", None)
            secret_value = (
                secret.get_secret_value() if hasattr(secret, "get_secret_value") else secret
            )
            if getattr(self, f"{name}_oauth_client_id", "") and secret_value:
                names.append(name)
        return names

    @property
    def post_login_origin(self) -> str:
        """Where the OAuth callback sends the browser back to."""
        if self.oauth_success_origin:
            return self.oauth_success_origin.rstrip("/")
        origins = self.allowed_origins
        return origins[0].rstrip("/") if origins else "http://localhost:5173"

    @property
    def email_sender(self) -> str:
        """The From address: EMAIL_FROM, or the SMTP account itself (Gmail's default)."""
        return self.email_from or self.smtp_username

    @property
    def owner_email(self) -> str:
        """Where the owner's own alerts go; empty when mail is not set up."""
        return self.owner_alert_email or self.email_sender

    @property
    def migration_database_url(self) -> str:
        """Use Neon's direct URL for DDL; fall back to the pooled URL."""
        return self.database_url_unpooled or self.database_url

    @model_validator(mode="after")
    def production_safety(self) -> "Settings":
        if self.app_env in {"staging", "production"}:
            if (
                len(self.jwt_secret.get_secret_value()) < 40
                or "change-before" in self.jwt_secret.get_secret_value()
            ):
                raise ValueError(
                    "JWT_SECRET must be unique, random, and at least 40 characters long "
                    "in staging and production"
                )
            if not self.database_url.startswith("postgresql+asyncpg://"):
                raise ValueError(
                    "DATABASE_URL must use PostgreSQL with asyncpg in staging and production"
                )
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in staging and production")
            if not self.redis_required or not self.redis_url:
                raise ValueError(
                    "REDIS_URL must be configured and REDIS_REQUIRED must be true "
                    "in staging and production"
                )
            if self.bootstrap_admin_password is not None:
                if self.bootstrap_admin_password.get_secret_value():
                    raise ValueError(
                        "Remove BOOTSTRAP_ADMIN_PASSWORD after the first admin account is created"
                    )
            if self.debug:
                raise ValueError("DEBUG must be false in staging and production")
            if "*" in self.allowed_origins:
                raise ValueError(
                    "FRONTEND_ORIGINS must not contain a wildcard in staging or production"
                )
            if self.configured_oauth_providers and not self.oauth_redirect_base.startswith(
                "https://"
            ):
                raise ValueError(
                    "OAUTH_REDIRECT_BASE must be the public https API URL when a social "
                    "sign-in provider is configured"
                )
        if self.redis_required and not self.redis_url:
            raise ValueError("REDIS_URL is required when REDIS_REQUIRED is true")
        if self.email_mode == "smtp" and (
            not self.smtp_username
            or self.smtp_password is None
            or not self.smtp_password.get_secret_value()
        ):
            raise ValueError(
                "SMTP_USERNAME and SMTP_PASSWORD are required when EMAIL_MODE is 'smtp'"
            )
        storage = (
            self.storage_endpoint,
            self.storage_bucket,
            self.storage_access_key_id,
            self.storage_secret_access_key and self.storage_secret_access_key.get_secret_value(),
        )
        if any(storage) and not all(storage):
            raise ValueError(
                "Set STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID and "
                "STORAGE_SECRET_ACCESS_KEY together, or none of them"
            )
        if self.ai_provider == "openai" and (
            not self.ai_api_url or self.ai_api_key is None or not self.ai_api_key.get_secret_value()
        ):
            raise ValueError("AI_API_URL and AI_API_KEY are required when AI_PROVIDER is 'openai'")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
