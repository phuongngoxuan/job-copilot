"""enable pgvector extension

First "real" migration after T-001's empty baseline. Every table that needs a VECTOR column
(e.g. `stories.embedding`, added in a later task) depends on this extension existing first.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-09

"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # IF NOT EXISTS: this runs against a shared Postgres instance (native, not a fresh
    # container per task) where the extension may already be enabled from an earlier run.
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS vector")
