"""Tests for app/scripts/try_extract.py — wired to fake_llm, never the real API."""

import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient
from app.ai.extract import TASK, TOOL_NAME
from app.core.config import Settings
from app.scripts.try_extract import main, run
from tests.conftest import FakeLLM, make_tool_response, sample_extraction_input

SAMPLE_JD = Path(__file__).resolve().parent / "data" / "jds" / "en_01_python_backend_usd.txt"


async def test_run_prints_extraction_json_for_a_jd_file(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    fake_llm.script(TASK, [make_tool_response(TOOL_NAME, sample_extraction_input())])

    @asynccontextmanager
    async def session_factory() -> AsyncIterator[AsyncSession]:
        yield db_session

    def client_factory() -> AIClient:
        return AIClient(
            transport=fake_llm, session_factory=session_factory, settings=Settings(_env_file=None)
        )

    output = await run(SAMPLE_JD, client_factory)

    assert json.loads(output)["title"] == "Senior Python Backend Engineer"
    sent = fake_llm.calls[0][1]["messages"][0]["content"]
    assert "FastAPI, SQLAlchemy 2.0" in sent  # the file's text is what got sent


def test_main_without_file_argument_prints_usage(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == 2
    assert "usage" in capsys.readouterr().err
