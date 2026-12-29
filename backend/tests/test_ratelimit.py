"""Rate limits can't be dodged by forging X-Forwarded-For."""

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.core.config import Settings
from app.core.ratelimit import client_ip, limit_form, over_limit


class CountingRedis:
    def __init__(self) -> None:
        self.counts: dict[str, int] = {}

    async def incrby(self, key: str, hits: int) -> int:
        self.counts[key] = self.counts.get(key, 0) + hits
        return self.counts[key]

    async def expire(self, key: str, seconds: int) -> bool:
        return True


def request(forwarded: str | None = None, peer: str = "10.0.0.1") -> Request:
    headers = [(b"x-forwarded-for", forwarded.encode())] if forwarded else []
    return Request({"type": "http", "headers": headers, "client": (peer, 1234)})


def settings(**overrides) -> Settings:
    return Settings(trust_proxy_headers=True, **overrides)


def test_reads_the_address_our_proxy_appended_not_the_clients_claim():
    forged = request("6.6.6.6, 203.0.113.7")
    assert client_ip(forged, settings()) == "203.0.113.7"


def test_counts_hops_from_the_right_behind_two_proxies():
    chain = request("6.6.6.6, 203.0.113.7, 10.1.1.1")
    assert client_ip(chain, settings(trusted_proxy_hops=2)) == "203.0.113.7"


def test_ignores_forwarded_headers_unless_told_to_trust_them():
    assert client_ip(request("6.6.6.6"), Settings()) == "10.0.0.1"


async def test_a_new_forged_address_each_time_does_not_reset_the_limit():
    redis = CountingRedis()
    for attempt in range(5):
        await limit_form(request(f"6.6.6.{attempt}, 203.0.113.7"), redis, settings(), "contact")
    with pytest.raises(HTTPException) as blocked:
        await limit_form(request("6.6.6.99, 203.0.113.7"), redis, settings(), "contact")
    assert blocked.value.status_code == 429


async def test_over_limit_without_redis_never_blocks():
    assert await over_limit(None, "k", 0, 60) is False


def edge(key: str, ip: str = "198.51.100.9") -> Request:
    headers = [(b"x-edge-proxy-key", key.encode()), (b"x-edge-client-ip", ip.encode())]
    return Request({"type": "http", "headers": headers, "client": ("10.0.0.1", 1234)})


def test_the_storefront_worker_passes_the_shoppers_address():
    with_secret = Settings(edge_proxy_secret="s3cret-edge-key")
    assert client_ip(edge("s3cret-edge-key"), with_secret) == "198.51.100.9"


def test_a_forged_edge_header_is_ignored():
    with_secret = Settings(edge_proxy_secret="s3cret-edge-key")
    assert client_ip(edge("guess"), with_secret) == "10.0.0.1"
    assert client_ip(edge("s3cret-edge-key"), Settings()) == "10.0.0.1"
