"""Tests for the shared async engine/session and the `get_db` FastAPI dependency."""

from sqlalchemy import text

from app.db.session import get_db, get_engine, get_sessionmaker


def test_get_engine_and_sessionmaker_are_cached() -> None:
    # Must be the *same* engine/sessionmaker across calls (lru_cache): a fresh one per call
    # would mean every request opens its own connection pool instead of sharing one.
    assert get_engine() is get_engine()
    assert get_sessionmaker() is get_sessionmaker()


async def test_get_db_yields_a_working_session_and_closes_it() -> None:
    agen = get_db()
    session = await agen.__anext__()

    result = await session.execute(text("SELECT 1"))
    assert result.scalar() == 1

    # Draining the generator runs its `finally: await session.close()`, exactly like FastAPI
    # does when the request ends — if close() ever raised, this would surface it.
    async for _ in agen:
        pass
