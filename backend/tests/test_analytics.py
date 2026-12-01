"""First-party analytics: events must actually be stored, and stays bounded."""

import pytest

from app.models import AnalyticsEvent
from tests.test_api import create_product, create_user


async def owner_headers(client) -> dict[str, str]:
    _, token = await create_user(client, role="owner", email="analytics-owner@example.com")
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_ingested_event_is_persisted(client) -> None:
    response = await client.post(
        "/api/v1/analytics/events",
        json={"session_id": "session-abc-1", "type": "product_view", "product_slug": "bone-hoodie"},
    )
    assert response.status_code == 202
    assert response.json() == {"accepted": True}

    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        stored = (await session.execute(AnalyticsEvent.__table__.select())).all()
    assert len(stored) == 1
    assert stored[0].product_slug == "bone-hoodie"

    headers = await owner_headers(client)
    events = await client.get("/api/v1/admin/analytics/events", headers=headers)
    assert events.status_code == 200
    assert [row["type"] for row in events.json()["events"]] == ["product_view"]


@pytest.mark.asyncio
async def test_product_performance_merges_views_with_sold_units_by_slug(client) -> None:
    product_id, _ = await create_product(client, stock=3)
    checkout = await client.post(
        "/api/v1/checkout",
        headers={"Idempotency-Key": "analytics-units-0001"},
        json={
            "lines": [
                {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1}
            ],
            "shipping": {
                "first_name": "Buyer",
                "last_name": "One",
                "email": "units@example.com",
                "address_line1": "12 Test Road",
                "city": "Cairo",
                "country_code": "EG",
            },
        },
    )
    assert checkout.status_code == 201
    await client.post(
        "/api/v1/analytics/events",
        json={
            "session_id": "session-units-1",
            "type": "product_view",
            "product_slug": "test-hoodie",
        },
    )

    headers = await owner_headers(client)
    response = await client.get("/api/v1/admin/analytics/products?days=30", headers=headers)
    assert response.status_code == 200
    rows = {row["slug"]: row for row in response.json()["products"]}

    # Views and sold units must land on the same row; grouping sold units by the
    # free-text product name used to produce a separate, never-matching key.
    assert set(rows) == {"test-hoodie"}
    assert rows["test-hoodie"]["views"] == 1
    assert rows["test-hoodie"]["units"] == 1
    assert rows["test-hoodie"]["revenueMinor"] == 7999


@pytest.mark.asyncio
async def test_unknown_event_type_is_rejected(client) -> None:
    response = await client.post(
        "/api/v1/analytics/events",
        json={"session_id": "session-abc-2", "type": "definitely-not-allowed"},
    )
    assert response.status_code == 400
