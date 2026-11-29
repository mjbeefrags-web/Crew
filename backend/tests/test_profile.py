import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.models import User


async def make_user(client, email: str = "profile@example.com") -> str:
    sessions = client._transport.app.state.test_sessions
    async with sessions() as session:
        user = User(
            email=email,
            password_hash=hash_password("a-safe-test-password-123"),
            first_name="Ada",
            last_name="Lovelace",
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)
        return create_access_token(
            user.id,
            user.role,
            Settings(
                _env_file=None,
                jwt_secret=SecretStr("test-secret-never-return-this-1234567890"),
            ),
        )


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


ADDRESS = {
    "label": "Home",
    "full_name": "Ada Lovelace",
    "phone": "+44 7700 900123",
    "line1": "12 Signal Street",
    "line2": "Flat 2",
    "city": "London",
    "region": "",
    "postal_code": "E1 6AN",
    "country_code": "gb",
    "is_default_shipping": False,
    "is_default_billing": False,
}


@pytest.mark.asyncio
async def test_profile_requires_auth_and_starts_empty(client):
    assert (await client.get("/api/v1/me/profile")).status_code == 401
    token = await make_user(client)
    response = await client.get("/api/v1/me/profile", headers=auth(token))
    assert response.status_code == 200
    body = response.json()
    assert body["first_name"] == "Ada"
    assert body["phone"] == ""
    assert body["addresses"] == []
    assert body["default_shipping_address_id"] is None


@pytest.mark.asyncio
async def test_profile_update_saves_name_and_phone(client):
    token = await make_user(client, "update@example.com")
    response = await client.patch(
        "/api/v1/me/profile",
        headers=auth(token),
        json={"first_name": "A.", "last_name": "Byte", "phone": "+20 100 555 0100"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["first_name"] == "A."
    assert body["last_name"] == "Byte"
    assert body["phone"] == "+20 100 555 0100"
    assert "password" not in response.text


@pytest.mark.asyncio
async def test_address_book_defaults_and_reassignment(client):
    token = await make_user(client, "addresses@example.com")
    first = await client.post(
        "/api/v1/me/addresses", headers=auth(token), json=ADDRESS
    )
    assert first.status_code == 201
    first_body = first.json()
    first_id = first_body["addresses"][0]["id"]
    # First saved address becomes both defaults, country code is normalised.
    assert first_body["default_shipping_address_id"] == first_id
    assert first_body["default_billing_address_id"] == first_id
    assert first_body["addresses"][0]["country_code"] == "GB"

    second_address = {
        **ADDRESS,
        "label": "Studio",
        "line1": "9 Workshop Lane",
        "city": "Manchester",
        "is_default_shipping": True,
    }
    second = await client.post(
        "/api/v1/me/addresses", headers=auth(token), json=second_address
    )
    assert second.status_code == 201
    body = second.json()
    second_id = next(
        item["id"] for item in body["addresses"] if item["label"] == "Studio"
    )
    assert body["default_shipping_address_id"] == second_id
    assert body["default_billing_address_id"] == first_id
    old = next(item for item in body["addresses"] if item["id"] == first_id)
    assert old["is_default_shipping"] is False

    switched = await client.patch(
        f"/api/v1/me/addresses/{first_id}/default",
        headers=auth(token),
        json={"kind": "shipping"},
    )
    assert switched.status_code == 200
    assert switched.json()["default_shipping_address_id"] == first_id

    removed = await client.delete(
        f"/api/v1/me/addresses/{first_id}", headers=auth(token)
    )
    assert removed.status_code == 200
    final = removed.json()
    assert len(final["addresses"]) == 1
    assert final["default_shipping_address_id"] == second_id
    assert final["default_billing_address_id"] == second_id


@pytest.mark.asyncio
async def test_address_validation_and_not_found(client):
    token = await make_user(client, "invalid@example.com")
    bad = await client.post(
        "/api/v1/me/addresses", headers=auth(token), json={**ADDRESS, "line1": ""}
    )
    assert bad.status_code == 422
    missing = await client.delete(
        "/api/v1/me/addresses/00000000-0000-0000-0000-000000000000",
        headers=auth(token),
    )
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "address_not_found"
