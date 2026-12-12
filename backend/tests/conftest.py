"""Shared pytest fixtures for tests that need a real database.

`db_session` runs each test inside its own connection + transaction against the dedicated
test database (`jobcopilot_test` — never the dev DB) and always rolls that transaction back
when the test ends. That is what makes test order irrelevant: a test can INSERT/UPDATE/DELETE
freely and the next test (sharing the same tables) will never see it.
"""

import asyncio
import sys
from collections.abc import AsyncIterator, Iterator

import pytest
import pytest_asyncio
from sqlalchemy import create_engine, text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, create_async_engine

from app.core.config import get_settings

if sys.platform == "win32":
    # psycopg3's async mode cannot run on Windows' default ProactorEventLoop (this project's
    # dev machine runs native Windows Postgres, not a Linux container) — must be set before
    # pytest-asyncio creates the first event loop, so this runs at conftest import time.
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

# A table that outlives any single test — created/dropped once by the module-scoped
# `_scratch_table_lifecycle` fixture below, independent of the per-test `_test_engine`
# setup/teardown — so the isolation tests in test_db_session.py write to something that
# really persists across the pair and therefore actually prove `db_session`'s rollback,
# instead of starting from a table that's recreated empty before every single test
# regardless of whether rollback happened.
SCRATCH_TABLE = "_pytest_scratch"


def _resolve_test_database_url() -> str:
    # Falls back to DATABASE_URL so CI (which only sets DATABASE_URL, pointed at jobcopilot_test
    # for the whole job) works without a second env var; local dev sets TEST_DATABASE_URL to keep
    # the dev DB (jobcopilot) and the test DB (jobcopilot_test) separate on the same instance.
    settings = get_settings()
    database_url = settings.test_database_url or settings.database_url
    if not database_url:
        raise RuntimeError(
            "Neither TEST_DATABASE_URL nor DATABASE_URL is set; tests need a database to run against."
        )
    return database_url


@pytest.fixture(scope="module")
def _scratch_table_lifecycle() -> Iterator[None]:
    """Creates SCRATCH_TABLE once per test module and drops it once at the end.

    Deliberately a plain *synchronous* engine, not `_test_engine`'s async one: a sync
    connection has no event loop to be tied to, so this module-scoped setup/teardown can
    safely outlive the function-scoped event loop that pytest-asyncio gives each test (and
    therefore each `_test_engine`). That's what lets the table — and any row a test writes to
    it inside `db_session` — actually persist from one test to the next, so the isolation
    tests in test_db_session.py are testing something real instead of starting from a table
    that's always empty regardless of whether `db_session` ever rolled back.
    """
    engine = create_engine(_resolve_test_database_url())
    with engine.begin() as conn:
        conn.execute(text(f"CREATE TABLE IF NOT EXISTS {SCRATCH_TABLE} (val TEXT NOT NULL)"))
    try:
        yield
    finally:
        with engine.begin() as conn:
            conn.execute(text(f"DROP TABLE IF EXISTS {SCRATCH_TABLE}"))
        engine.dispose()


@pytest_asyncio.fixture
async def _test_engine() -> AsyncIterator[AsyncEngine]:
    # Function-scoped (one engine per test, not shared across the session): an AsyncEngine's
    # connections are tied to the event loop that created them, and pytest-asyncio gives each
    # test its own loop by default — sharing one engine across tests would reuse connections
    # bound to an already-closed loop. No longer touches SCRATCH_TABLE: that table's lifecycle
    # is now owned by the module-scoped `_scratch_table_lifecycle` fixture above, precisely so
    # it doesn't get wiped and recreated around every single test.
    engine = create_async_engine(_resolve_test_database_url())
    try:
        yield engine
    finally:
        await engine.dispose()


@pytest_asyncio.fixture
async def db_session(_test_engine: AsyncEngine) -> AsyncIterator[AsyncSession]:
    conn: AsyncConnection
    async with _test_engine.connect() as conn:
        transaction = await conn.begin()
        session = AsyncSession(bind=conn, expire_on_commit=False)
        try:
            yield session
        finally:
            await session.close()
            # Never commit: this is the whole mechanism that keeps tests from seeing each
            # other's writes, regardless of whether the test itself committed/flushed.
            await transaction.rollback()
