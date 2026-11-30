"""Create admin_audit_log (append-only) + admin roles hardening.

Additive only. Reversible. No data loss. No secrets stored.
Revision ID: f8a1b2c3d4e5
Revises: e7f8a9b0c1d2
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f8a1b2c3d4e5"
down_revision: str | None = "e7f8a9b0c1d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "admin_audit_log",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "actor_user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("actor_role", sa.String(32), nullable=False, server_default=""),
        sa.Column("action", sa.String(120), nullable=False),
        sa.Column("resource", sa.String(120), nullable=False, server_default=""),
        sa.Column("resource_id", sa.String(120), nullable=False, server_default=""),
        sa.Column("outcome", sa.String(20), nullable=False, server_default="success"),
        sa.Column("request_id", sa.String(120), nullable=False, server_default=""),
        sa.Column("metadata", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_admin_audit_actor_created", "admin_audit_log", ["actor_user_id", "created_at"]
    )
    op.create_index("ix_admin_audit_action_created", "admin_audit_log", ["action", "created_at"])
    op.create_index("ix_admin_audit_resource", "admin_audit_log", ["resource", "resource_id"])
    op.create_index("ix_admin_audit_log_actor_user_id", "admin_audit_log", ["actor_user_id"])
    op.create_index("ix_admin_audit_log_created_at", "admin_audit_log", ["created_at"])
    # Widen role column to hold the new role names (additive, safe).
    with op.batch_alter_table("users") as batch:
        batch.alter_column(
            "role", type_=sa.String(32), existing_nullable=False, server_default="customer"
        )


def downgrade() -> None:
    op.drop_index("ix_admin_audit_log_created_at", table_name="admin_audit_log")
    op.drop_index("ix_admin_audit_log_actor_user_id", table_name="admin_audit_log")
    op.drop_index("ix_admin_audit_resource", table_name="admin_audit_log")
    op.drop_index("ix_admin_audit_action_created", table_name="admin_audit_log")
    op.drop_index("ix_admin_audit_actor_created", table_name="admin_audit_log")
    op.drop_table("admin_audit_log")
