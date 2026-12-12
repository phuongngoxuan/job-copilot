"""Tests for app/ai/client.py — one test (or more) per T-004 acceptance criterion.

All tests use `fake_llm` or an in-memory HTTP mock: nothing here ever reaches the real API.
"""

from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

import httpx2
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import (
    VN_TZ,
    AIClient,
    AnthropicTransport,
    BudgetExceeded,
    LLMError,
    LLMResponse,
    TransientLLMError,
    Usage,
    get_ai_client,
)
from app.core.config import ModelPrice, Settings, get_settings
from app.db.models import AiCall
from tests.conftest import FakeLLM, make_text_response

FIXED_NOW = datetime(2026, 12, 10, 9, 0, tzinfo=VN_TZ)


def _settings(**overrides: Any) -> Settings:
    # _env_file=None: tests must not depend on (or read) a developer's local .env.
    return Settings(_env_file=None, **overrides)


class _Sleeps:
    """Records backoff delays instead of really sleeping, so retry tests take milliseconds."""

    def __init__(self) -> None:
        self.delays: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.delays.append(seconds)


def _make_client(
    fake_llm: FakeLLM, db_session: AsyncSession, settings: Settings | None = None
) -> tuple[AIClient, _Sleeps]:
    @asynccontextmanager
    async def session_factory() -> AsyncIterator[AsyncSession]:
        # Reuse the test's rolled-back session so ai_calls rows never outlive the test.
        yield db_session

    sleeps = _Sleeps()
    client = AIClient(
        transport=fake_llm,
        session_factory=session_factory,
        settings=settings or _settings(),
        sleep=sleeps,
        now=lambda: FIXED_NOW,
    )
    return client, sleeps


async def _call(client: AIClient, **overrides: Any) -> LLMResponse:
    kwargs: dict[str, Any] = {
        "task": "extract_jd",
        "model": client.settings.model_fast,
        "system": "You extract job descriptions.",
        "messages": [{"role": "user", "content": "<jd>Python dev</jd>"}],
        "prompt_version": "extract_jd_v1",
        "max_tokens": 512,
    }
    kwargs.update(overrides)
    return await client.call(**kwargs)


async def _rows(db_session: AsyncSession) -> list[AiCall]:
    return list((await db_session.scalars(select(AiCall).order_by(AiCall.id))).all())


# --- Acceptance 1: retry on 529/timeout then succeed; give up with a clear message -----------


async def test_retries_on_overload_then_succeeds(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    ok = make_text_response("done")
    fake_llm.script(
        "extract_jd", [TransientLLMError("529 overloaded"), TransientLLMError("529 overloaded"), ok]
    )
    client, sleeps = _make_client(fake_llm, db_session)

    result = await _call(client)

    assert result == ok
    assert len(fake_llm.calls) == 3
    assert sleeps.delays == [1, 2]


async def test_retries_on_timeout_then_succeeds(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    ok = make_text_response("done")
    fake_llm.script("extract_jd", [TransientLLMError("request timed out"), ok])
    client, sleeps = _make_client(fake_llm, db_session)

    assert await _call(client) == ok
    assert sleeps.delays == [1]


async def test_gives_up_after_three_retries_with_clear_message(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    fake_llm.script("extract_jd", [TransientLLMError("529 overloaded") for _ in range(4)])
    client, sleeps = _make_client(fake_llm, db_session)

    with pytest.raises(LLMError, match=r"extract_jd.*4 attempts.*529 overloaded"):
        await _call(client)

    assert len(fake_llm.calls) == 4
    assert sleeps.delays == [1, 2, 4]


async def test_permanent_error_is_not_retried(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    fake_llm.script("extract_jd", [LLMError("400 invalid request")])
    client, sleeps = _make_client(fake_llm, db_session)

    with pytest.raises(LLMError, match="400 invalid request"):
        await _call(client)

    assert len(fake_llm.calls) == 1
    assert sleeps.delays == []


# --- Acceptance 2: exactly one ai_calls row per call, including failures ---------------------


async def test_success_writes_exactly_one_row_with_usage_and_cost(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    settings = _settings(
        model_prices={
            "test-model": ModelPrice(input=Decimal(1), output=Decimal(5), cache_read=Decimal("0.1"))
        }
    )
    fake_llm.script(
        "extract_jd",
        [TransientLLMError("529"), make_text_response("ok", input_tokens=1_000_000, output_tokens=200_000)],
    )
    client, _ = _make_client(fake_llm, db_session, settings)

    await _call(client, model="test-model")

    rows = await _rows(db_session)
    assert len(rows) == 1  # one row per call(), not per retry attempt
    row = rows[0]
    assert (row.task, row.model, row.prompt_version) == ("extract_jd", "test-model", "extract_jd_v1")
    assert (row.input_tokens, row.output_tokens) == (1_000_000, 200_000)
    assert row.success is True
    assert row.error is None
    # 1M input * $1/MTok + 0.2M output * $5/MTok = $2
    assert row.cost_usd == Decimal("2.000000")
    assert row.latency_ms is not None
    assert row.latency_ms >= 0


async def test_failure_writes_exactly_one_row_with_error(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    fake_llm.script("extract_jd", [TransientLLMError("529 overloaded") for _ in range(4)])
    client, _ = _make_client(fake_llm, db_session)

    with pytest.raises(LLMError):
        await _call(client)

    rows = await _rows(db_session)
    assert len(rows) == 1
    assert rows[0].success is False
    assert rows[0].error is not None
    assert "529 overloaded" in rows[0].error
    assert rows[0].cost_usd == Decimal(0)


async def test_cost_includes_cache_read_and_write_tokens(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    settings = _settings(
        model_prices={
            "test-model": ModelPrice(
                input=Decimal(3), output=Decimal(15), cache_read=Decimal("0.3"), cache_write=Decimal("3.75")
            )
        }
    )
    response = LLMResponse(
        content=[{"type": "text", "text": "ok"}],
        stop_reason="end_turn",
        usage=Usage(
            input_tokens=0, output_tokens=0, cache_read_tokens=1_000_000, cache_write_tokens=1_000_000
        ),
    )
    fake_llm.script("extract_jd", [response])
    client, _ = _make_client(fake_llm, db_session, settings)

    await _call(client, model="test-model")

    row = (await _rows(db_session))[0]
    assert (row.cache_read_tokens, row.cache_write_tokens) == (1_000_000, 1_000_000)
    assert row.cost_usd == Decimal("4.050000")


# --- Acceptance 3: over budget -> BudgetExceeded, no API call --------------------------------


async def test_budget_exceeded_raises_without_calling_api(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    db_session.add(
        AiCall(task="extract_jd", model="m", cost_usd=Decimal("1.0"), success=True, created_at=FIXED_NOW)
    )
    await db_session.flush()
    fake_llm.script("extract_jd", [make_text_response("never sent")])
    client, _ = _make_client(fake_llm, db_session, _settings(ai_daily_budget_usd=1.0))

    with pytest.raises(BudgetExceeded):
        await _call(client)

    assert fake_llm.calls == []
    assert len(await _rows(db_session)) == 1  # only the seeded row: a refused call is not logged


async def test_budget_counts_early_morning_spend_in_vietnam_time(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    # 06:00 today in Vietnam is still *yesterday* in UTC — a UTC-based "today" would miss
    # this spend. The budget day must follow the user's clock.
    early_today = FIXED_NOW.replace(hour=6, minute=0)
    assert early_today.astimezone(UTC).day == 9  # guard: the premise of this test really holds
    db_session.add(AiCall(task="x", model="m", cost_usd=Decimal("5.0"), success=True, created_at=early_today))
    await db_session.flush()
    client, _ = _make_client(fake_llm, db_session, _settings(ai_daily_budget_usd=1.0))

    with pytest.raises(BudgetExceeded):
        await _call(client)


async def test_budget_ignores_yesterdays_spend(fake_llm: FakeLLM, db_session: AsyncSession) -> None:
    yesterday_late = FIXED_NOW.replace(hour=0, minute=0) - timedelta(minutes=1)
    db_session.add(
        AiCall(task="x", model="m", cost_usd=Decimal("5.0"), success=True, created_at=yesterday_late)
    )
    await db_session.flush()
    ok = make_text_response("ok")
    fake_llm.script("extract_jd", [ok])
    client, _ = _make_client(fake_llm, db_session, _settings(ai_daily_budget_usd=1.0))

    assert await _call(client) == ok


# --- Request shaping ---------------------------------------------------------------------------


async def test_cache_system_marks_system_prompt_for_prompt_caching(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    fake_llm.script("extract_jd", [make_text_response("ok")])
    client, _ = _make_client(fake_llm, db_session)

    await _call(client, cache_system=True, tools=[{"name": "t"}], tool_choice={"type": "tool", "name": "t"})

    _, params = fake_llm.calls[0]
    assert params["system"] == [
        {"type": "text", "text": "You extract job descriptions.", "cache_control": {"type": "ephemeral"}}
    ]
    assert params["tools"] == [{"name": "t"}]
    assert params["tool_choice"] == {"type": "tool", "name": "t"}


async def test_plain_system_prompt_and_no_tools_by_default(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    fake_llm.script("extract_jd", [make_text_response("ok")])
    client, _ = _make_client(fake_llm, db_session)

    await _call(client)

    _, params = fake_llm.calls[0]
    assert params["system"] == "You extract job descriptions."
    assert "tools" not in params
    assert "tool_choice" not in params
    assert params["max_tokens"] == 512


async def test_unknown_model_price_fails_before_calling_api(
    fake_llm: FakeLLM, db_session: AsyncSession
) -> None:
    client, _ = _make_client(fake_llm, db_session)

    with pytest.raises(ValueError, match="no price configured"):
        await _call(client, model="model-without-price")

    assert fake_llm.calls == []


# --- Real transport: SDK errors are mapped to transient/permanent (HTTP mocked in memory) -----


def _transport(handler: Any) -> AnthropicTransport:
    http_client = httpx2.AsyncClient(transport=httpx2.MockTransport(handler))
    return AnthropicTransport(api_key="test-key", timeout=5, http_client=http_client)


_OK_BODY = {
    "id": "msg_1",
    "type": "message",
    "role": "assistant",
    "model": "m",
    "content": [{"type": "text", "text": "hi"}],
    "stop_reason": "end_turn",
    "stop_sequence": None,
    "usage": {
        "input_tokens": 10,
        "output_tokens": 5,
        "cache_read_input_tokens": 3,
        "cache_creation_input_tokens": 2,
    },
}
_PARAMS: dict[str, Any] = {"model": "m", "max_tokens": 10, "messages": [{"role": "user", "content": "x"}]}


async def test_transport_maps_successful_message_to_llm_response() -> None:
    transport = _transport(lambda request: httpx2.Response(200, json=_OK_BODY))

    result = await transport.create(task="t", params=_PARAMS)

    assert result.content[0]["type"] == "text"
    assert result.content[0]["text"] == "hi"
    assert result.stop_reason == "end_turn"
    assert (result.usage.input_tokens, result.usage.output_tokens) == (10, 5)
    assert (result.usage.cache_read_tokens, result.usage.cache_write_tokens) == (3, 2)


@pytest.mark.parametrize("status", [408, 429, 500, 529])
async def test_transport_maps_rate_limit_and_server_errors_to_transient(status: int) -> None:
    body = {"type": "error", "error": {"type": "overloaded_error", "message": "busy"}}
    transport = _transport(lambda request: httpx2.Response(status, json=body))

    with pytest.raises(TransientLLMError, match=str(status)):
        await transport.create(task="t", params=_PARAMS)


async def test_transport_maps_timeout_to_transient() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout("slow", request=request)

    with pytest.raises(TransientLLMError, match="timeout"):
        await _transport(handler).create(task="t", params=_PARAMS)


async def test_transport_maps_bad_request_to_permanent_error() -> None:
    body = {"type": "error", "error": {"type": "invalid_request_error", "message": "bad"}}
    transport = _transport(lambda request: httpx2.Response(400, json=body))

    with pytest.raises(LLMError, match="400") as exc_info:
        await transport.create(task="t", params=_PARAMS)

    assert not isinstance(exc_info.value, TransientLLMError)


@pytest.mark.parametrize(
    "response",
    [
        httpx2.Response(200, content=b"{not json", headers={"content-type": "application/json"}),
        httpx2.Response(200, json={"unexpected": "shape"}),
    ],
    ids=["malformed-json", "wrong-shape"],
)
async def test_transport_maps_malformed_success_body_to_llm_error(response: httpx2.Response) -> None:
    # Whatever the SDK raises for a broken 200 must come out as LLMError, so AIClient still
    # logs the failed call and services never have to know SDK exception types.
    with pytest.raises(LLMError):
        await _transport(lambda request: response).create(task="t", params=_PARAMS)


# --- Process-wide factory ----------------------------------------------------------------------


@pytest.fixture
def _fresh_ai_client_cache() -> Iterator[None]:
    get_settings.cache_clear()
    get_ai_client.cache_clear()
    yield
    get_settings.cache_clear()
    get_ai_client.cache_clear()


@pytest.mark.usefixtures("_fresh_ai_client_cache")
def test_get_ai_client_without_api_key_fails_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")

    with pytest.raises(LLMError, match="ANTHROPIC_API_KEY"):
        get_ai_client()


@pytest.mark.usefixtures("_fresh_ai_client_cache")
def test_get_ai_client_passes_configured_timeout_to_sdk(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    client = get_ai_client()

    assert client.settings.ai_timeout_seconds == 60
    transport = client._transport
    assert isinstance(transport, AnthropicTransport)
    assert transport._sdk.timeout == 60
