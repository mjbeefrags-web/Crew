"""Customer profile and saved address book endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import current_user
from app.db.session import get_session
from app.models import Address, User
from app.schemas import (
    AddressIn,
    AddressOut,
    DefaultAddressIn,
    ProfileOut,
    ProfileUpdateIn,
)

router = APIRouter(prefix="/me", tags=["profile"])


async def load_profile(session: AsyncSession, user_id: UUID) -> User:
    user = await session.scalar(
        select(User)
        .where(User.id == user_id, User.is_active.is_(True))
        .options(selectinload(User.addresses))
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "inactive_user", "message": "This account is unavailable."},
        )
    return user


def profile_payload(user: User) -> ProfileOut:
    addresses = sorted(
        user.addresses, key=lambda item: (str(item.created_at), str(item.id))
    )
    return ProfileOut(
        id=user.id,
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        phone=user.phone,
        role=user.role,
        addresses=[AddressOut.model_validate(item) for item in addresses],
        default_shipping_address_id=next(
            (item.id for item in addresses if item.is_default_shipping), None
        ),
        default_billing_address_id=next(
            (item.id for item in addresses if item.is_default_billing), None
        ),
    )


def clear_defaults(
    addresses: list[Address], address_id: UUID, kind: str
) -> None:
    field = f"is_default_{kind}"
    for address in addresses:
        if address.id != address_id:
            setattr(address, field, False)


async def find_address(user: User, address_id: UUID, session: AsyncSession) -> Address:
    address = next((item for item in user.addresses if item.id == address_id), None)
    if address is None:
        fetched = await session.scalar(
            select(Address).where(Address.id == address_id, Address.user_id == user.id)
        )
        if fetched is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "address_not_found", "message": "Address not found."},
            )
        return fetched
    return address


@router.get("/profile", response_model=ProfileOut)
async def get_profile(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    return profile_payload(await load_profile(session, user.id))


@router.patch("/profile", response_model=ProfileOut)
async def update_profile(
    payload: ProfileUpdateIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    profile_user = await load_profile(session, user.id)
    if payload.first_name is not None:
        profile_user.first_name = payload.first_name
    if payload.last_name is not None:
        profile_user.last_name = payload.last_name
    if payload.phone is not None:
        profile_user.phone = payload.phone
    await session.commit()
    return profile_payload(profile_user)


@router.post("/addresses", response_model=ProfileOut, status_code=status.HTTP_201_CREATED)
async def create_address(
    payload: AddressIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    profile_user = await load_profile(session, user.id)
    is_first = not profile_user.addresses
    address = Address(
        user_id=profile_user.id,
        **payload.model_dump(),
    )
    if is_first:
        address.is_default_shipping = True
        address.is_default_billing = True
    session.add(address)
    await session.commit()
    if address.is_default_shipping:
        clear_defaults(profile_user.addresses, address.id, "shipping")
    if address.is_default_billing:
        clear_defaults(profile_user.addresses, address.id, "billing")
    profile_user.addresses.append(address)
    await session.commit()
    return profile_payload(profile_user)


@router.patch("/addresses/{address_id}", response_model=ProfileOut)
async def update_address(
    address_id: UUID,
    payload: AddressIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    profile_user = await load_profile(session, user.id)
    address = await find_address(profile_user, address_id, session)
    for key, value in payload.model_dump().items():
        setattr(address, key, value)
    if address.is_default_shipping:
        clear_defaults(profile_user.addresses, address.id, "shipping")
    if address.is_default_billing:
        clear_defaults(profile_user.addresses, address.id, "billing")
    await session.commit()
    return profile_payload(profile_user)


@router.patch("/addresses/{address_id}/default", response_model=ProfileOut)
async def set_default_address(
    address_id: UUID,
    payload: DefaultAddressIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    profile_user = await load_profile(session, user.id)
    address = await find_address(profile_user, address_id, session)
    clear_defaults(profile_user.addresses, address.id, payload.kind)
    setattr(address, f"is_default_{payload.kind}", True)
    await session.commit()
    return profile_payload(profile_user)


@router.delete("/addresses/{address_id}", response_model=ProfileOut)
async def delete_address(
    address_id: UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ProfileOut:
    profile_user = await load_profile(session, user.id)
    address = await find_address(profile_user, address_id, session)
    was_shipping = address.is_default_shipping
    was_billing = address.is_default_billing
    if address not in profile_user.addresses:
        profile_user.addresses.append(address)
    profile_user.addresses.remove(address)
    await session.commit()
    remaining = [item for item in profile_user.addresses if item.id != address_id]
    if was_shipping and remaining and not any(
        item.is_default_shipping for item in remaining
    ):
        remaining[0].is_default_shipping = True
    if was_billing and remaining and not any(item.is_default_billing for item in remaining):
        remaining[0].is_default_billing = True
    await session.commit()
    return profile_payload(profile_user)
