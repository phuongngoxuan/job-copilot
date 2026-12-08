"""Shared async SQLAlchemy engine/session, and the `get_db` FastAPI dependency.

Built once per process (cached, not per-request) so requests share a pooled connection
instead of opening a fresh one every time. `api/` is allowed to import this module (and only
this module) from `app.db` — see `API_ALLOWED_DB_IMPORTS` in tests/test_architecture.py —
because a request handler needs a session, but must never reach past it into ORM models.
"""

from collections.abc import AsyncIterator
from functools import lru_cache

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings


@lru_cache
def get_engine() -> AsyncEngine:
    # pool_pre_ping avoids handing out a connection the DB has silently dropped (idle timeout,
    # restart) — cheap (one `SELECT 1`) compared to a request failing with a stale connection.
    return create_async_engine(get_settings().database_url, pool_pre_ping=True)


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    # expire_on_commit=False: response models are built right after commit, in the same
    # request; without this every attribute access after commit would trigger a lazy reload.
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency: one session per request, always closed when the request ends."""
    session = get_sessionmaker()()
    try:
        yield session
    finally:
        await session.close()
