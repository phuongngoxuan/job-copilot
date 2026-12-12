"""Shared pytest fixtures for tests that need a real database.

`db_session` runs each test inside its own connection + transaction against the dedicated
test database (`jobcopilot_test` — never the dev DB) and always rolls that transaction back
when the test ends. That is what makes test order irrelevant: a test can INSERT/UPDATE/DELETE
freely and the next test (sharing the same tables) will never see it.
"""

import asyncio
import sys
from collections.abc import AsyncIterator, Iterator, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import pytest
import pytest_asyncio
from alembic import command
from alembic.config import Config as AlembicConfig
from sqlalchemy import create_engine, text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, create_async_engine

from app.ai.client import AIClient, LLMResponse, Usage
from app.core.config import Settings, get_settings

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


@pytest.fixture(scope="session")
def _migrated_test_db() -> str:
    """Brings the test DB to `alembic upgrade head` once per test run, returns its URL.

    Without this, every task that adds a migration needs someone to remember to migrate
    jobcopilot_test by hand before tests pass locally. Upgrading is idempotent, so it is
    harmless in CI where the workflow already migrated. No alembic.ini is loaded on purpose:
    its logging section would run `fileConfig`, which disables the app's existing loggers
    and would break log-capturing tests.
    """
    database_url = _resolve_test_database_url()
    config = AlembicConfig()
    config.set_main_option("script_location", str(Path(__file__).resolve().parent.parent / "alembic"))
    config.attributes["database_url"] = database_url
    command.upgrade(config, "head")
    return database_url


@pytest_asyncio.fixture
async def _test_engine(_migrated_test_db: str) -> AsyncIterator[AsyncEngine]:
    # Function-scoped (one engine per test, not shared across the session): an AsyncEngine's
    # connections are tied to the event loop that created them, and pytest-asyncio gives each
    # test its own loop by default — sharing one engine across tests would reuse connections
    # bound to an already-closed loop. No longer touches SCRATCH_TABLE: that table's lifecycle
    # is now owned by the module-scoped `_scratch_table_lifecycle` fixture above, precisely so
    # it doesn't get wiped and recreated around every single test.
    engine = create_async_engine(_migrated_test_db)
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


# --------------------------------------------------------------------------------------
# fake_llm — the ONLY way tests talk to "Claude" (CLAUDE.md: tests never call the real API)
# --------------------------------------------------------------------------------------


def make_text_response(text_out: str, *, input_tokens: int = 100, output_tokens: int = 20) -> LLMResponse:
    return LLMResponse(
        content=[{"type": "text", "text": text_out}],
        stop_reason="end_turn",
        usage=Usage(input_tokens=input_tokens, output_tokens=output_tokens),
    )


def make_tool_response(name: str, tool_input: dict[str, Any], *, tool_id: str = "toolu_1") -> LLMResponse:
    """A reply in which Claude calls tool `name` with `tool_input` (what forced tool_choice yields)."""
    return LLMResponse(
        content=[{"type": "tool_use", "id": tool_id, "name": name, "input": tool_input}],
        stop_reason="tool_use",
        usage=Usage(input_tokens=900, output_tokens=200),
    )


def sample_extraction_input(**overrides: Any) -> dict[str, Any]:
    """A valid `save_job_extraction` tool input (matches tests/data/jds/en_01_python_backend_usd.txt)."""
    data: dict[str, Any] = {
        "title": "Senior Python Backend Engineer",
        "company": None,
        "location": "Hà Nội",
        "work_mode": "hybrid",
        "level": "senior",
        "salary_min_million_vnd": None,
        "salary_max_million_vnd": None,
        "salary_raw": "$2,000 - $3,500 per month (gross)",
        "years_exp_min": 4,
        "skills_required": ["python", "fastapi", "postgresql"],
        "skills_nice": ["aws"],
        "company_type": "product",
        "red_flags": [],
        "green_flags": ["hybrid 2 ngày/tuần"],
        "summary_vi": "Công ty SaaS Singapore tuyển backend Python senior.",
    }
    data.update(overrides)
    return data


class FakeLLM:
    """Stand-in for the real transport: replies are scripted per `task`, in order.

    A scripted item may be an Exception instance — it is raised instead of returned, which is
    how tests simulate timeouts/overload without any network. Every request is recorded in
    `calls` so a test can assert on what was (or was NOT) sent.
    """

    def __init__(self) -> None:
        self.scripts: dict[str, list[LLMResponse | Exception]] = {}
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def script(self, task: str, items: Sequence[LLMResponse | Exception]) -> None:
        self.scripts[task] = list(items)

    async def create(self, *, task: str, params: dict[str, Any]) -> LLMResponse:
        self.calls.append((task, params))
        queue = self.scripts.get(task)
        if not queue:
            # Fail loudly: an unscripted call means the test doesn't know what code it exercises.
            raise AssertionError(f"fake_llm: no scripted response left for task {task!r}")
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


@pytest.fixture
def fake_llm() -> FakeLLM:
    return FakeLLM()


@pytest.fixture
def fake_ai_client(fake_llm: FakeLLM, db_session: AsyncSession) -> AIClient:
    """A real AIClient (budget guard, cost log) whose transport is `fake_llm`, logging into db_session."""

    @asynccontextmanager
    async def session_factory() -> AsyncIterator[AsyncSession]:
        yield db_session

    async def no_sleep(_: float) -> None:
        return None

    return AIClient(
        transport=fake_llm,
        session_factory=session_factory,
        settings=Settings(_env_file=None, usd_vnd_rate=26_000),
        sleep=no_sleep,
    )
