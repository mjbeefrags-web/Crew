import pytest

from tests.test_api import create_product, create_user


@pytest.mark.asyncio
async def test_admin_metrics_exposes_formulas_and_server_computed_kpis(client):
    assert (await client.get("/api/v1/admin/metrics")).status_code == 401
    _, token = await create_user(client, role="admin", email="metrics-admin@example.test")
    headers = {"Authorization": f"Bearer {token}"}
    response = await client.get("/api/v1/admin/metrics?days=7", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "server"
    assert body["days"] == 7
    assert "aov_minor" in body["kpis"]
    assert "sell_through" in body["kpis"]
    assert "gross_margin_proxy" in body["kpis"]
    assert "AOV = net_revenue_minor / paid_orders" not in body["formulas"].values()
    assert "net_revenue_minor / paid_orders" in body["formulas"]["aov_minor"]
    assert len(body["trend"]) == 7
    assert "moving_average_7d" in body["trend"][0]


@pytest.mark.asyncio
async def test_archive_product_removes_it_from_active_sale(client):
    product_id, _ = await create_product(client)
    _, token = await create_user(client, role="admin", email="archive-admin@example.test")
    headers = {"Authorization": f"Bearer {token}"}
    response = await client.delete(f"/api/v1/admin/products/{product_id}", headers=headers)
    assert response.status_code == 204
    listed = await client.get("/api/v1/products")
    assert all(item["id"] != str(product_id) for item in listed.json()["items"])


# --- Prometheus /metrics hardening (S8) -------------------------------------
def _metrics_request(authorization: str | None = None):
    from starlette.requests import Request

    headers = []
    if authorization is not None:
        headers.append((b"authorization", authorization.encode("latin-1")))
    return Request({"type": "http", "method": "GET", "path": "/metrics", "headers": headers})


def _prod_settings(**overrides):
    from pydantic import SecretStr

    from app.core.config import Settings

    base = dict(
        _env_file=None,
        app_env="production",
        database_url="postgresql+asyncpg://u:p@db.example.test/crewww",
        jwt_secret=SecretStr("x" * 48),
        cookie_secure=True,
        redis_required=True,
        redis_url="redis://cache.example.test:6379/0",
        frontend_origins="https://shop.example.test",
    )
    base.update(overrides)
    return Settings(**base)


@pytest.mark.asyncio
async def test_metrics_403_in_production_without_token():
    from fastapi import HTTPException

    from app.main import require_metrics_access

    with pytest.raises(HTTPException) as exc:
        await require_metrics_access(_metrics_request(), _prod_settings())
    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_metrics_requires_bearer_when_token_set():
    from fastapi import HTTPException
    from pydantic import SecretStr

    from app.main import require_metrics_access

    settings = _prod_settings(metrics_token=SecretStr("scrape-secret"))
    with pytest.raises(HTTPException) as exc:
        await require_metrics_access(_metrics_request(), settings)
    assert exc.value.status_code == 401
    with pytest.raises(HTTPException):
        await require_metrics_access(_metrics_request("Bearer nope"), settings)
    await require_metrics_access(_metrics_request("Bearer scrape-secret"), settings)
