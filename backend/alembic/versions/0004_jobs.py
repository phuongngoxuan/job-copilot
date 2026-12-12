"""create jobs table

Job descriptions + extracted fields (design.md 6.1), with `status`/`ingest_status` added by
T-010, GIN indexes for skill filtering and full-text search, and a generated `search_tsv`.

The SQL expressions are copied here rather than imported from app.db.models on purpose: a
migration must keep producing the same schema even after the model changes later.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-10

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SEARCH_TSV_EXPR = (
    "to_tsvector('simple'::regconfig, "
    "coalesce(title, '') || ' ' || coalesce(company, '') || ' ' || coalesce(raw_text, ''))"
)


def upgrade() -> None:
    op.create_table(
        "jobs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source", sa.String(length=30), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column("raw_text", sa.Text(), nullable=False),
        sa.Column("content_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("company", sa.Text(), nullable=True),
        sa.Column("location", sa.Text(), nullable=True),
        sa.Column("work_mode", sa.String(length=10), nullable=True),
        sa.Column("level", sa.String(length=15), nullable=True),
        sa.Column("salary_min", sa.Integer(), nullable=True),
        sa.Column("salary_max", sa.Integer(), nullable=True),
        sa.Column("salary_currency", sa.String(length=3), nullable=True),
        sa.Column("salary_raw", sa.Text(), nullable=True),
        sa.Column("years_exp_min", sa.SmallInteger(), nullable=True),
        sa.Column("skills_required", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("skills_nice", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("company_type", sa.String(length=15), nullable=True),
        sa.Column("red_flags", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("green_flags", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("summary_vi", sa.Text(), nullable=True),
        sa.Column("rule_score", sa.SmallInteger(), nullable=True),
        sa.Column("ai_score", sa.SmallInteger(), nullable=True),
        sa.Column("final_score", sa.SmallInteger(), nullable=True),
        sa.Column("fit_analysis", postgresql.JSONB(), nullable=True),
        sa.Column("extraction_ver", sa.String(length=20), nullable=True),
        sa.Column("posted_at", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=10), server_default="new", nullable=False),
        sa.Column("ingest_status", sa.String(length=10), server_default="pending", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column(
            "search_tsv",
            postgresql.TSVECTOR(),
            sa.Computed(SEARCH_TSV_EXPR, persisted=True),
            nullable=True,
        ),
        sa.UniqueConstraint("content_hash", name="uq_jobs_content_hash"),
        sa.CheckConstraint("status IN ('new', 'saved', 'ignored')", name="ck_jobs_status"),
        sa.CheckConstraint(
            "ingest_status IN ('pending', 'done', 'failed')",
            name="ck_jobs_ingest_status",
        ),
    )
    op.create_index("ix_jobs_skills_required", "jobs", ["skills_required"], postgresql_using="gin")
    op.create_index("ix_jobs_search_tsv", "jobs", ["search_tsv"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_index("ix_jobs_search_tsv", table_name="jobs")
    op.drop_index("ix_jobs_skills_required", table_name="jobs")
    op.drop_table("jobs")
