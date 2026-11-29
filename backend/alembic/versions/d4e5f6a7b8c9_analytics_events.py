"""Create analytics_events for first-party behaviour and live-user metrics.

Revision ID: d4e5f6a7b8c9
Revises: c1a2b3d4e5f6
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d4e5f6a7b8c9"
down_revision: str | None = "c1a2b3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "analytics_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("type", sa.String(48), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("product_id", sa.String(64), nullable=True),
        sa.Column("product_slug", sa.String(200), nullable=True),
        sa.Column("sku", sa.String(100), nullable=True),
        sa.Column("drop_slug", sa.String(120), nullable=True),
        sa.Column("destination", sa.String(120), nullable=True),
        sa.Column("query", sa.String(200), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_analytics_events_session_id", "analytics_events", ["session_id"])
    op.create_index("ix_analytics_events_type", "analytics_events", ["type"])
    op.create_index(
        "ix_analytics_events_type_created", "analytics_events", ["type", "created_at"]
    )
    op.create_index(
        "ix_analytics_events_product_created",
        "analytics_events",
        ["product_id", "created_at"],
    )
    op.create_index(
        "ix_analytics_events_session_created",
        "analytics_events",
        ["session_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_analytics_events_session_created", table_name="analytics_events")
    op.drop_index("ix_analytics_events_product_created", table_name="analytics_events")
    op.drop_index("ix_analytics_events_type_created", table_name="analytics_events")
    op.drop_index("ix_analytics_events_type", table_name="analytics_events")
    op.drop_index("ix_analytics_events_session_id", table_name="analytics_events")
    op.drop_table("analytics_events")
