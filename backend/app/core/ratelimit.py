"""Who is calling, and how often: client IPs and fixed-window rate limits."""

import hmac

from fastapi import Request
from redis.asyncio import Redis

from app.core.config import Settings
from app.core.errors import api_error


def client_ip(request: Request, settings: Settings) -> str:
    """The caller's address, for rate limiting.

    Behind proxies we trust, X-Forwarded-For is a list each proxy appends to:
    the entries on the right were written by our proxies, anything to the
    left of them by the client, who can put whatever it likes there. So the
    caller is the entry `trusted_proxy_hops` from the right, never the first.
    """
    secret = settings.edge_proxy_secret.get_secret_value() if settings.edge_proxy_secret else ""
    if secret:
        key = request.headers.get("x-edge-proxy-key", "")
        edge_ip = request.headers.get("x-edge-client-ip", "").strip()
        if edge_ip and hmac.compare_digest(key.encode(), secret.encode()):
            return edge_ip
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for", "")
        hops = [hop.strip() for hop in forwarded.split(",") if hop.strip()]
        if hops:
            return hops[-min(settings.trusted_proxy_hops, len(hops))]
        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip
    return request.client.host if request.client else "unknown"


async def over_limit(
    redis: Redis | None, key: str, limit: int, window_seconds: int, hits: int = 1
) -> bool:
    """Count `hits` on `key`; True once it has had more than `limit` in the window.

    Raises when Redis is configured but failing, so callers decide whether to
    fail open or closed.
    """
    if redis is None:
        return False
    attempts = await redis.incrby(key, hits)
    if attempts == hits:
        await redis.expire(key, window_seconds)
    return attempts > limit


async def limit_form(
    request: Request,
    redis: Redis | None,
    settings: Settings,
    form: str,
    limit: int = 5,
    window_seconds: int = 600,
) -> None:
    """Rate-limit a public form per address. Fails open if Redis is down:
    a contact form that stops working is worse than a little spam."""
    try:
        blocked = await over_limit(
            redis, f"form:{form}:{client_ip(request, settings)}", limit, window_seconds
        )
    except Exception:
        return
    if blocked:
        raise api_error(429, "too_many_requests", "Too many requests. Try again in a few minutes.")
