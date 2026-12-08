"""Shared pytest fixtures for tests that need a real database.

`db_session` runs each test inside its own connection + transaction against the dedicated
test database (`jobcopilot_test` — never the dev DB) and always rolls that transaction back
when the test ends. That is what makes test order irrelevant: a test can INSERT/UPDATE/DELETE
freely and the next test (sharing the same tables) will never see it.
"""

import asyncio
import sys
from collections.abc import AsyncIterator

import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, create_async_engine

from app.core.config import get_settings

if sys.platform == "win32":
    # psycopg3's async mode cannot run on Windows' default ProactorEventLoop (this project's
    # dev machine runs native Windows Postgres, not a Linux container) — must be set before
    # pytest-asyncio creates the first event loop, so this runs at conftest import time.
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

# A table that outlives any single test (created/dropped by the session-scoped fixture, outside
# every test's own transaction) so the isolation tests below have something real to write to.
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


@pytest_asyncio.fixture
async def _test_engine() -> AsyncIterator[AsyncEngine]:
    # Function-scoped (one engine per test, not shared across the session): an AsyncEngine's
    # connections are tied to the event loop that created them, and pytest-asyncio gives each
    # test its own loop by default — sharing one engine across tests would reuse connections
    # bound to an already-closed loop.
    engine = create_async_engine(_resolve_test_database_url())
    async with engine.begin() as conn:
        await conn.execute(text(f"CREATE TABLE IF NOT EXISTS {SCRATCH_TABLE} (val TEXT NOT NULL)"))
    try:
        yield engine
    finally:
        async with engine.begin() as conn:
            await conn.execute(text(f"DROP TABLE IF EXISTS {SCRATCH_TABLE}"))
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
