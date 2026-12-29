"""Keep only the indexes that queries use, and add the two that were missing.

Revision ID: a3c5e7f9b1d2
Revises: e2a4c6d8f0b1
Create Date: 2026-12-28

Four of the seven indexes on analytics_events were never used and took more
room than the events themselves, on a database with a 1 GB limit. The owner's
order list sorts by date alone, and the clean-up finds old guest carts by
date: neither had an index. No row changes.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a3c5e7f9b1d2"
down_revision: str | None = "e2a4c6d8f0b1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UNUSED = {
    "ix_analytics_events_session_id": ["session_id"],
    "ix_analytics_events_type": ["type"],
    "ix_analytics_events_product_created": ["product_id", "created_at"],
    "ix_analytics_events_session_created": ["session_id", "created_at"],
}


def upgrade() -> None:
    for name in UNUSED:
        op.drop_index(name, table_name="analytics_events")
    op.create_index("ix_orders_created", "orders", ["created_at"])
    op.create_index("ix_carts_updated", "carts", ["updated_at"])


def downgrade() -> None:
    op.drop_index("ix_carts_updated", table_name="carts")
    op.drop_index("ix_orders_created", table_name="orders")
    for name, columns in UNUSED.items():
        op.create_index(name, "analytics_events", columns)
