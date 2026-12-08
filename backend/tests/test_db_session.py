"""Acceptance test for T-002: two consecutive tests must not see each other's data.

Both tests write/read through the same `db_session` fixture and the same scratch table.
If the fixture's rollback (see conftest.py) ever stopped happening, test B would see test
A's row and fail — that is the whole point of running them in this fixed order.
"""

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import SCRATCH_TABLE


async def test_a_writes_a_row_that_must_not_survive(db_session: AsyncSession) -> None:
    await db_session.execute(text(f"INSERT INTO {SCRATCH_TABLE} (val) VALUES ('from-test-a')"))
    result = await db_session.execute(text(f"SELECT val FROM {SCRATCH_TABLE}"))

    assert result.scalars().all() == ["from-test-a"]


async def test_b_does_not_see_test_a_row(db_session: AsyncSession) -> None:
    # If test A's transaction had been committed instead of rolled back, this table would
    # already contain "from-test-a" here.
    result = await db_session.execute(text(f"SELECT val FROM {SCRATCH_TABLE}"))

    assert result.scalars().all() == []
