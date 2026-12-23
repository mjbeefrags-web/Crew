import json
import re
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

from app.core import egypt

PHONE_CHARACTERS = re.compile(r"^\+?[0-9 ()\-]+$")


def normalize_phone(value: str) -> str:
    """Trim a phone number and check it looks like one (8 to 15 digits).

    Spacing and punctuation are kept as typed; an empty value stays empty.
    """
    value = " ".join(value.split())
    if not value:
        return ""
    digits = sum(character.isdigit() for character in value)
    if not PHONE_CHARACTERS.match(value) or not 8 <= digits <= 15:
        raise ValueError("Enter a phone number of 8 to 15 digits.")
    return value


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    email: EmailStr
    first_name: str
    last_name: str
    role: str
    is_active: bool


class AddressBase(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    full_name: str = Field(min_length=1, max_length=160)
    phone: str = Field(default="", max_length=32)
    line1: str = Field(min_length=1, max_length=200)
    line2: str = Field(default="", max_length=200)
    city: str = Field(min_length=1, max_length=120)
    region: str = Field(default="", max_length=120)
    postal_code: str = Field(default="", max_length=32)
    country_code: str = Field(min_length=2, max_length=3)
    is_default_shipping: bool = False
    is_default_billing: bool = False

    @model_validator(mode="before")
    @classmethod
    def strip_text(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {
                key: item.strip() if isinstance(item, str) else item for key, item in value.items()
            }
        return value

    @field_validator("country_code")
    @classmethod
    def uppercase_country(cls, value: str) -> str:
        code = value.upper()
        if not code.isalpha():
            raise ValueError("country_code must contain letters only")
        return code


class AddressIn(AddressBase):
    pass


class AddressOut(AddressBase):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    created_at: datetime
    updated_at: datetime


class ProfileOut(BaseModel):
    id: UUID
    email: EmailStr
    first_name: str
    last_name: str
    phone: str
    role: str
    addresses: list[AddressOut]
    default_shipping_address_id: UUID | None = None
    default_billing_address_id: UUID | None = None


class ProfileUpdateIn(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=100)
    last_name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=32)

    @model_validator(mode="before")
    @classmethod
    def strip_text(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {
                key: item.strip() if isinstance(item, str) else item for key, item in value.items()
            }
        return value


class DefaultAddressIn(BaseModel):
    kind: Literal["shipping", "billing"]


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class PasswordResetRequestIn(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class PasswordResetConfirmIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=12, max_length=128)


class PasswordResetRequestedOut(BaseModel):
    status: Literal["requested"] = "requested"


class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AuthSessionOut(BaseModel):
    authenticated: bool
    access_token: str | None = None
    user: UserOut | None = None


class ColorOut(BaseModel):
    name: str
    value: str


class SpecificationsOut(BaseModel):
    material: str = ""
    fit: str = ""
    care: str = ""
    details: str = ""


class ProductVariantOut(BaseModel):
    id: str
    sku: str
    size: str
    color: str
    colorValue: str
    price: float
    salePrice: float | None = None
    stockQuantity: int


class ProductOut(BaseModel):
    id: str
    slug: str
    name: str
    category: str
    price: float
    currency: str
    audience: str
    color: str
    sizes: list[str]
    imageUrl: str
    isNew: bool
    collection: str
    description: str
    available: bool
    bestSeller: bool
    colors: list[ColorOut]
    specifications: SpecificationsOut
    salePrice: float | None = None
    fit: str | None = None
    wash: str | None = None
    ageBand: str | None = None
    galleryUrls: list[str] = Field(default_factory=list)
    isPreviewData: bool = True
    variants: list[ProductVariantOut] = Field(default_factory=list)


class ProductPageOut(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    pageSize: int


class ProductCreateIn(BaseModel):
    slug: str = Field(min_length=2, max_length=180, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=40)
    audience: str = "unisex"
    description: str = ""
    collection: str = Field(min_length=2, max_length=160)
    currency: str = Field(default="EGP", min_length=3, max_length=3)
    image_url: str = ""
    sizes: list[str] = Field(min_length=1, max_length=30)
    colors: list[ColorOut] = Field(min_length=1, max_length=20)
    price_minor: int = Field(ge=0)
    stock_quantity: int = Field(default=0, ge=0)
    featured: bool = False
    is_new: bool = False
    best_seller: bool = False
    status: Literal["draft", "active", "sample", "archived"] = "draft"


class ProductUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    collection: str | None = Field(default=None, min_length=2, max_length=160)
    image_url: str | None = Field(default=None, max_length=500)
    price_minor: int | None = Field(default=None, ge=0)
    stock_quantity: int | None = Field(default=None, ge=0)
    status: Literal["draft", "active", "sample", "archived"] | None = None
    featured: bool | None = None
    is_new: bool | None = None
    best_seller: bool | None = None


class AdminVariantOut(BaseModel):
    id: UUID
    sku: str
    size: str
    color: str
    price_minor: int
    stock_quantity: int


class AdminProductOut(ProductOut):
    variants: list[AdminVariantOut]


class CategoryCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class CollectionCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=180, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(default="", max_length=1000)


class InventoryAdjustIn(BaseModel):
    delta: int = Field(ge=-100000, le=100000)
    reason: str = Field(min_length=3, max_length=200)

    @field_validator("delta")
    @classmethod
    def nonzero_delta(cls, value: int) -> int:
        if value == 0:
            raise ValueError("Inventory adjustment must be nonzero")
        return value


class CartLineIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=180)
    size: str = Field(min_length=1, max_length=32)
    color: str = Field(min_length=1, max_length=64)
    quantity: int = Field(ge=1, le=20)

    @field_validator("product_id")
    @classmethod
    def normalize_product_id(cls, value: str) -> str:
        return value.strip().lower()


class CartQuantityIn(BaseModel):
    quantity: int = Field(ge=1, le=20)


class CartItemOut(BaseModel):
    id: UUID
    variant_id: UUID
    sku: str
    product_id: UUID
    product_name: str
    image_url: str
    size: str
    color: str
    quantity: int
    unit_price_minor: int
    currency: str


class CartOut(BaseModel):
    # None until something is added: looking at the shop stores nothing.
    id: UUID | None
    items: list[CartItemOut]
    subtotal_minor: int
    currency: str


class ShippingIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    # Optional in the API so older clients keep working; the storefront
    # requires it for cash on delivery. Stored in its own orders.phone column.
    phone: str = Field(default="", max_length=32)
    address_line1: str = Field(min_length=3, max_length=200)
    address_line2: str = Field(default="", max_length=200)
    city: str = Field(min_length=2, max_length=100)
    region: str = Field(default="", max_length=100)
    postal_code: str = Field(default="", max_length=30)
    country_code: Literal["EG"] = "EG"
    # The checkout map pin, when the customer dropped one (both or neither).
    latitude: float | None = Field(default=None, ge=egypt.LATITUDE[0], le=egypt.LATITUDE[1])
    longitude: float | None = Field(default=None, ge=egypt.LONGITUDE[0], le=egypt.LONGITUDE[1])

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        value = normalize_phone(value)
        if value:
            egypt.national_phone(value)
        return value

    @field_validator("first_name", "last_name")
    @classmethod
    def check_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not egypt.NAME.match(value):
            raise ValueError("Use letters only.")
        return value

    @field_validator("address_line1", "address_line2", "city")
    @classmethod
    def tidy_text(cls, value: str) -> str:
        return " ".join(value.split())

    @field_validator("address_line1")
    @classmethod
    def check_street(cls, value: str) -> str:
        if not any(character.isalpha() for character in value):
            raise ValueError("Add the street name.")
        return value

    @field_validator("region")
    @classmethod
    def check_region(cls, value: str) -> str:
        return egypt.governorate(value) if value.strip() else ""

    @field_validator("postal_code")
    @classmethod
    def check_postcode(cls, value: str) -> str:
        value = value.strip()
        if value and not re.fullmatch(r"\d{5}", value):
            raise ValueError("Egyptian postcodes have 5 digits.")
        return value

    @model_validator(mode="after")
    def pin_is_whole(self) -> "ShippingIn":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("A map pin needs both latitude and longitude.")
        return self


class CheckoutIn(BaseModel):
    lines: list[CartLineIn] = Field(min_length=1, max_length=30)
    shipping: ShippingIn
    delivery_method: Literal["standard", "express"] = "standard"
    payment_method: Literal["cash-on-delivery"] = "cash-on-delivery"
    # The total the customer was shown. When it no longer matches, the order is
    # not placed and the answer carries the new amounts. Optional, so older
    # clients keep working.
    expected_total_minor: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def unique_variants(self) -> "CheckoutIn":
        keys = [(line.product_id, line.size, line.color.casefold()) for line in self.lines]
        if len(keys) != len(set(keys)):
            raise ValueError("A product variant can appear only once in checkout lines")
        return self


class OrderItemOut(BaseModel):
    product_name: str
    sku: str
    size: str
    color: str
    unit_price_minor: int
    quantity: int


class OrderOut(BaseModel):
    id: UUID
    created_at: datetime
    status: str
    email: EmailStr
    phone: str = ""
    currency: str
    subtotal_minor: int
    delivery_minor: int
    total_minor: int
    items: list[OrderItemOut]
    payment_status: str
    # Where it is going (street, city, region, postcode, country), for the
    # customer's receipt and order page.
    shipping_address: dict[str, str | float | None] = {}
    # Courier tracking number and latest courier state, once shipped.
    courier_tracking: str = ""
    courier_state: str = ""
    # True when checkout answers with an order an earlier try already placed.
    already_placed: bool = False


class OrderFindIn(BaseModel):
    reference: str = Field(min_length=1, max_length=60)
    phone: str = Field(min_length=1, max_length=40)


class OrderFoundOut(BaseModel):
    id: UUID
    key: str


class UnsubscribeIn(BaseModel):
    token: str = Field(min_length=1, max_length=120)


class AdminOrderStatusIn(BaseModel):
    status: str = Field(pattern=r"^(processing|shipped|delivered|cancelled)$")


class NewsletterIn(BaseModel):
    email: EmailStr


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    topic: str = Field(min_length=2, max_length=80)
    message: str = Field(min_length=10, max_length=4000)


class ImageUploadIn(BaseModel):
    filename: str = Field(min_length=3, max_length=180)
    data: str = Field(min_length=32, max_length=8_000_000)


class AiAdviseIn(BaseModel):
    question: str = Field(default="", max_length=400)
    signals: dict[str, Any] = Field(default_factory=dict)
    # An admin's own model, from their profile in the admin site. Used for
    # this one request and never stored on the server. Any OpenAI-compatible
    # chat-completions URL (OpenAI, Groq, OpenRouter, a local Ollama).
    api_url: str = Field(default="", max_length=300)
    api_key: SecretStr | None = Field(default=None, max_length=300)
    model: str = Field(default="", max_length=100)

    @model_validator(mode="after")
    def bounded_signals(self) -> "AiAdviseIn":
        if len(json.dumps(self.signals, default=str)) > 64_000:
            raise ValueError("signals payload is too large")
        return self


class AiRecommendation(BaseModel):
    title: str
    detail: str
    priority: Literal["high", "medium", "low"]
    horizon: str
    evidence: str


class AiSource(BaseModel):
    title: str
    excerpt: str


class AiAdviceOut(BaseModel):
    provider: str
    summary: str
    recommendations: list[AiRecommendation]
    sources: list[AiSource]


class PageOut(BaseModel):
    """Pagination envelope shared by the admin list endpoints."""

    total: int
    page: int
    page_size: int


class AdminProductPageOut(PageOut):
    items: list[AdminProductOut]


class AdminCustomerPageOut(PageOut):
    items: list[UserOut]


class AdminOrderPageOut(PageOut):
    items: list[OrderOut]


class AdminAuditEntryOut(BaseModel):
    id: UUID
    actor_user_id: UUID | None = None
    actor_role: str
    action: str
    resource: str
    resource_id: str
    outcome: str
    request_id: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class AdminAuditPageOut(PageOut):
    items: list[AdminAuditEntryOut]


class AdminContactMessageOut(BaseModel):
    id: UUID
    name: str
    email: str
    topic: str
    message: str
    created_at: datetime


class AdminContactPageOut(PageOut):
    items: list[AdminContactMessageOut]


class AdminNewsletterOut(BaseModel):
    id: UUID
    email: str
    created_at: datetime


class AdminNewsletterPageOut(PageOut):
    items: list[AdminNewsletterOut]


class OAuthProviderOut(BaseModel):
    name: str
    label: str


class OAuthProvidersOut(BaseModel):
    providers: list[OAuthProviderOut]


class OAuthExchangeIn(BaseModel):
    code: str = Field(min_length=20, max_length=4000)
