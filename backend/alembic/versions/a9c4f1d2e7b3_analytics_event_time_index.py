"""Index analytics_events by time for live and trend queries.

Revision ID: a9c4f1d2e7b3
Revises: b2c3d4e5f6a7
Create Date: 2026-12-01

`/admin/analytics/live` and `/admin/analytics/series` filter on `created_at`
alone. The existing composite indexes all lead with another column, so those
queries fell back to a sequential scan that grows with every recorded event.
The index is also declared in ``app.models`` so ``alembic check`` stays clean.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a9c4f1d2e7b3"
down_revision: str | None = "b2c3d4e5f6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index("ix_analytics_events_created", "analytics_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_analytics_events_created", table_name="analytics_events")
