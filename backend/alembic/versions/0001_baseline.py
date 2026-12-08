"""baseline: empty starting point for the migration chain

Exists so `alembic downgrade -1` has somewhere to go once the first real migration (T-002) is added.

Revision ID: 0001
Revises:
Create Date: 2026-12-08

"""

from collections.abc import Sequence

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
