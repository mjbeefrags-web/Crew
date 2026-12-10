"""Track each order's courier shipment.

Revision ID: d9e1f3a5b7c9
Revises: c6e8f0a2b4d1
Create Date: 2026-12-10

When an order is handed to the courier (Bosta), its tracking number and the
courier's latest state are kept on the order. Existing orders get empty
values; nothing else about them changes.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d9e1f3a5b7c9"
down_revision: str | None = "c6e8f0a2b4d1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "orders",
        sa.Column("courier_tracking", sa.String(length=64), nullable=False, server_default=""),
    )
    op.add_column(
        "orders",
        sa.Column("courier_state", sa.String(length=64), nullable=False, server_default=""),
    )
    op.create_index("ix_orders_courier_tracking", "orders", ["courier_tracking"])


def downgrade() -> None:
    op.drop_index("ix_orders_courier_tracking", table_name="orders")
    with op.batch_alter_table("orders") as batch:
        batch.drop_column("courier_state")
        batch.drop_column("courier_tracking")
