"""Store a contact phone number on every order.

Revision ID: b5d7e9f1a3c2
Revises: a9c4f1d2e7b3
Create Date: 2026-12-07

Cash-on-delivery couriers need to reach the customer. Existing orders get an
empty string; nothing else about them changes.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b5d7e9f1a3c2"
down_revision: str | None = "a9c4f1d2e7b3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "orders",
        sa.Column("phone", sa.String(length=32), nullable=False, server_default=""),
    )


def downgrade() -> None:
    with op.batch_alter_table("orders") as batch:
        batch.drop_column("phone")
