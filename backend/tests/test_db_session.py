"""Acceptance test for T-002: two consecutive tests must not see each other's data.

Both tests write/read through the same `db_session` fixture and the same scratch table.
If the fixture's rollback (see conftest.py) ever stopped happening, test B would see test
A's row and fail — that is the whole point of running them in this fixed order.

The module-scoped `_scratch_table_lifecycle` fixture (applied to the whole module below)
creates SCRATCH_TABLE once before either test runs and drops it once after both are done,
independent of the per-test `_test_engine`/`db_session` setup. That's what makes this an
actual proof: the table isn't recreated empty between the two tests, so test B would only
pass by *not* seeing test A's row if `db_session` really rolled it back.
"""

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import SCRATCH_TABLE

pytestmark = pytest.mark.usefixtures("_scratch_table_lifecycle")


async def test_a_writes_a_row_that_must_not_survive(db_session: AsyncSession) -> None:
    await db_session.execute(text(f"INSERT INTO {SCRATCH_TABLE} (val) VALUES ('from-test-a')"))
    result = await db_session.execute(text(f"SELECT val FROM {SCRATCH_TABLE}"))

    assert result.scalars().all() == ["from-test-a"]


async def test_b_does_not_see_test_a_row(db_session: AsyncSession) -> None:
    # If test A's transaction had been committed instead of rolled back, this table would
    # already contain "from-test-a" here.
    result = await db_session.execute(text(f"SELECT val FROM {SCRATCH_TABLE}"))

    assert result.scalars().all() == []
