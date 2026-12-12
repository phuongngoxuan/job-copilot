"""create job_status_events table

Inbox triage history (T-028): when the user saved/ignored a JD, and what the app suggested,
so KPIs U1 (time to decide) and U2 (agreement with should_apply) can be measured.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-12

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Copied, not imported from app.db.models (same reason as 0006).
_STATUSES = "'new', 'saved', 'ignored'"


def upgrade() -> None:
    op.create_table(
        "job_status_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("job_id", sa.Integer(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_status", sa.String(10), nullable=False),
        sa.Column("to_status", sa.String(10), nullable=False),
        sa.Column("suggested_apply", sa.Boolean(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(f"to_status IN ({_STATUSES})", name="ck_job_status_events_to_status"),
    )
    op.create_index("ix_job_status_events_job_id", "job_status_events", ["job_id"])


def downgrade() -> None:
    op.drop_index("ix_job_status_events_job_id", table_name="job_status_events")
    op.drop_table("job_status_events")
