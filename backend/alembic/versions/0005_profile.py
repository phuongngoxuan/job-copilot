"""create profile table

The single user's profile (design.md 6.1). A CHECK on id = 1 keeps it to exactly one row.
List columns are NOT NULL with empty defaults so readers never have to tell NULL from [].

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-12

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "profile",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("full_cv_text", sa.Text(), nullable=True),
        sa.Column("skills", postgresql.JSONB(), server_default="[]", nullable=False),
        sa.Column("target_roles", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("salary_expect_min", sa.Integer(), nullable=True),
        sa.Column("preferred_locations", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column(
            "preferred_company_types", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False
        ),
        sa.Column("dealbreakers", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("id = 1", name="ck_profile_single_row"),
    )


def downgrade() -> None:
    op.drop_table("profile")
