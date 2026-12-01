"""Concurrency load driver for the CREWWW API (local or isolated staging only).

Why this exists: k6 and Locust are not installed in this project, and adding a
binary/runtime dependency for one benchmark is not justified. This driver uses
httpx, which the backend already depends on, and mirrors the real read paths a
visitor takes.

Safety rules baked in:

* It refuses any host that is not loopback unless ``--allow-remote`` is given,
  so it cannot be pointed at production by accident.
* It never calls checkout or payment endpoints, so no order or charge is
  created. Cart writes use the mock mode stack and a throwaway cookie.
* Every request has a timeout; a stuck socket cannot stall the run.

Usage:

    cd backend
    ./.venv/Scripts/python.exe ../perf/loadtest.py --concurrency 10,50,100 --duration 15

Output is a table per level plus a JSON file under perf/results/.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
import statistics
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlparse

import httpx

SEARCH_TERMS = ["hoodie", "psychedelic", "cargo", "tee", "lunar", "void", "z", "embroidered"]


def percentile(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round(fraction * (len(ordered) - 1)))))
    return ordered[index]


class Recorder:
    def __init__(self) -> None:
        self.latencies: list[float] = []
        self.statuses: dict[int, int] = {}
        self.errors: list[str] = []
        self.lock = asyncio.Lock()

    async def record(self, status: int, elapsed_ms: float, path: str) -> None:
        async with self.lock:
            self.latencies.append(elapsed_ms)
            self.statuses[status] = self.statuses.get(status, 0) + 1
            if status >= 500:
                self.errors.append(f"{status} {path}")

    def summary(self, seconds: float) -> dict[str, object]:
        total = len(self.latencies)
        failed = sum(count for status, count in self.statuses.items() if status >= 400)
        return {
            "requests": total,
            "rps": round(total / seconds, 2) if seconds else 0.0,
            "p50_ms": round(percentile(self.latencies, 0.50), 2),
            "p95_ms": round(percentile(self.latencies, 0.95), 2),
            "p99_ms": round(percentile(self.latencies, 0.99), 2),
            "mean_ms": round(statistics.fmean(self.latencies), 2) if total else 0.0,
            "max_ms": round(max(self.latencies), 2) if total else 0.0,
            "error_rate": round(failed / total, 4) if total else 0.0,
            "statuses": {str(k): v for k, v in sorted(self.statuses.items())},
            "server_errors": self.errors[:5],
        }


async def timed(
    client: httpx.AsyncClient, recorder: Recorder, method: str, url: str, **kwargs
) -> httpx.Response | None:
    started = time.perf_counter()
    try:
        response = await client.request(method, url, timeout=20.0, **kwargs)
    except Exception as exc:  # timeout, reset, DNS
        await recorder.record(599, (time.perf_counter() - started) * 1000, url)
        recorder.errors.append(f"599 {type(exc).__name__} {url}")
        return None
    await recorder.record(
        response.status_code, (time.perf_counter() - started) * 1000, urlparse(url).path
    )
    return response


async def discover_catalog(client: httpx.AsyncClient, base: str) -> list[dict]:
    response = await client.get(f"{base}/api/v1/products?page=1&page_size=24", timeout=20.0)
    response.raise_for_status()
    items = response.json().get("items", [])
    usable = []
    for item in items:
        variant = next(
            (v for v in item.get("variants", []) if v.get("stockQuantity", 0) > 0), None
        )
        if variant:
            usable.append(
                {
                    "slug": item["slug"],
                    "size": variant["size"],
                    "color": variant["color"],
                    "product_id": item["id"],
                }
            )
    return usable


async def worker(
    base: str, catalog: list[dict], recorder: Recorder, stop: asyncio.Event, mix: int
) -> None:
    # One cookie jar per worker models one browser session.
    async with httpx.AsyncClient(base_url=base, follow_redirects=False, http2=False) as client:
        while not stop.is_set():
            try:
                if mix == 0:
                    await timed(client, recorder, "GET", "/api/v1/products?page=1&page_size=24")
                elif mix == 1:
                    term = random.choice(SEARCH_TERMS)
                    await timed(client, recorder, "GET", f"/api/v1/products?term={term}")
                elif mix == 2 and catalog:
                    item = random.choice(catalog)
                    await timed(client, recorder, "GET", f"/api/v1/products/{item['slug']}")
                elif mix == 3 and catalog:
                    item = random.choice(catalog)
                    # A real session does not add the same line 200 times in a
                    # row, and the API correctly caps a line at 20 pieces.
                    # Empty the cart first so this measures the write path, not
                    # the quantity guard.
                    await timed(client, recorder, "DELETE", "/api/v1/cart")
                    await timed(
                        client,
                        recorder,
                        "POST",
                        "/api/v1/cart/items",
                        json={
                            "product_id": item["product_id"],
                            "size": item["size"],
                            "color": item["color"],
                            "quantity": 1,
                        },
                    )
                elif mix == 4:
                    await timed(
                        client,
                        recorder,
                        "POST",
                        "/api/v1/analytics/events",
                        json={
                            "session_id": f"load-{random.randint(1, 10000):05d}",
                            "type": "page_view",
                        },
                    )
                elif mix == 5:
                    await timed(client, recorder, "GET", "/api/v1/collections")
                else:
                    await timed(client, recorder, "GET", "/api/v1/products?page=1&page_size=24")
            except Exception:
                # A single failed journey must not kill the worker loop.
                continue


async def run_level(base: str, catalog: list[dict], concurrency: int, duration: float) -> dict:
    recorder = Recorder()
    stop = asyncio.Event()
    mixes = [0, 1, 1, 2, 3, 4, 5]
    tasks = [
        asyncio.create_task(worker(base, catalog, recorder, stop, mixes[index % len(mixes)]))
        for index in range(concurrency)
    ]
    started = time.perf_counter()
    await asyncio.sleep(duration)
    stop.set()
    await asyncio.gather(*tasks, return_exceptions=True)
    elapsed = time.perf_counter() - started
    summary = recorder.summary(elapsed)
    summary["concurrency"] = concurrency
    summary["duration_seconds"] = round(elapsed, 2)
    return summary


async def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="CREWWW concurrency load driver")
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--concurrency", default="10,50,100")
    parser.add_argument("--duration", type=float, default=15.0)
    parser.add_argument("--allow-remote", action="store_true")
    parser.add_argument("--out", default="")
    args = parser.parse_args(argv)

    host = urlparse(args.base_url).hostname or ""
    if host not in {"127.0.0.1", "localhost", "::1"} and not args.allow_remote:
        print(
            f"Refusing to load test {host}: only loopback targets are allowed without "
            "--allow-remote. Never run this against production.",
            file=sys.stderr,
        )
        return 2

    levels = [int(value) for value in args.concurrency.split(",") if value.strip()]
    async with httpx.AsyncClient(base_url=args.base_url, timeout=20.0) as client:
        catalog = await discover_catalog(client, args.base_url.rstrip("/"))
    print(f"catalog variants available for journeys: {len(catalog)}")

    results = []
    for level in levels:
        print(f"--- concurrency={level} duration={args.duration}s ---", flush=True)
        summary = await run_level(args.base_url.rstrip("/"), catalog, level, args.duration)
        results.append(summary)
        print(
            "rps={rps} p50={p50_ms}ms p95={p95_ms}ms p99={p99_ms}ms errors={error_rate} "
            "statuses={statuses}".format(**summary),
            flush=True,
        )
        # Brief cool-down so the next level does not inherit a backlog.
        await asyncio.sleep(3)

    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    out_path = Path(args.out or f"perf/results/load-{timestamp}.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(
            {"base_url": args.base_url, "generated_at": timestamp, "levels": results}, indent=2
        ),
        encoding="utf-8",
    )
    print(f"wrote {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
