"""The ONE place the app talks to the Claude API (CLAUDE.md: never import `anthropic` elsewhere).

Why a wrapper at all, instead of calling the SDK directly from each service:
- retry/backoff, timeout, cost logging and the daily budget guard are enforced in one spot —
  a new AI feature cannot "forget" them;
- the SDK sits behind a tiny `LLMTransport` protocol, so tests swap in `fake_llm` and never
  touch the network, and services never see SDK types (they get our own `LLMResponse`).
"""

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from functools import lru_cache
from typing import TYPE_CHECKING, Any, Protocol

import anthropic
from anthropic.types import Message
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import ModelPrice, Settings, get_settings
from app.db.models import AiCall
from app.db.session import get_sessionmaker

if TYPE_CHECKING:
    # Type-only: httpx2 is the anthropic SDK's own HTTP library (a transitive dependency), so
    # the app must not depend on it at runtime — only tests inject a mock client through it.
    import httpx2

logger = logging.getLogger(__name__)

# 408 (request timeout) and 409 (conflict) are retried by the SDK's own default policy too.
_RETRYABLE_STATUS = {408, 409, 429}

# Vietnam has no DST, so a fixed offset is exact and avoids needing the tzdata package on Windows.
VN_TZ = timezone(timedelta(hours=7), name="Asia/Ho_Chi_Minh")

# 1 initial attempt + 3 retries; delays double each time so a briefly overloaded API gets room.
BACKOFF_SECONDS: tuple[float, ...] = (1, 2, 4)
MAX_ATTEMPTS = len(BACKOFF_SECONDS) + 1

_TOKENS_PER_PRICE_UNIT = Decimal(1_000_000)  # prices in config are USD per million tokens
_COST_QUANTUM = Decimal("0.000001")  # matches NUMERIC(10, 6) in ai_calls.cost_usd


class LLMError(Exception):
    """A call failed for good (non-retryable error, or retries exhausted). Message says why."""


class TransientLLMError(LLMError):
    """Raised by a transport for failures worth retrying: 429, 5xx/529, timeout, connection."""


class BudgetExceeded(LLMError):  # noqa: N818  # name fixed by the T-004 spec/design docs
    """Today's AI spend already reached `AI_DAILY_BUDGET_USD`; the request was NOT sent."""


@dataclass(frozen=True)
class Usage:
    input_tokens: int
    output_tokens: int
    cache_read_tokens: int = 0
    cache_write_tokens: int = 0


@dataclass(frozen=True)
class LLMResponse:
    # Plain dicts (the API's JSON shape), not SDK objects, so callers stay SDK-agnostic.
    content: list[dict[str, Any]]
    stop_reason: str | None
    usage: Usage


class LLMTransport(Protocol):
    async def create(self, *, task: str, params: dict[str, Any]) -> LLMResponse: ...


SessionFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]


class AnthropicTransport:
    """Real transport: one SDK request, with SDK errors translated into transient/permanent."""

    def __init__(
        self, *, api_key: str, timeout: float, http_client: "httpx2.AsyncClient | None" = None
    ) -> None:
        # max_retries=0: AIClient owns retrying. Leaving the SDK's own retries on would multiply
        # attempts (and latency) and hide them from our log.
        self._sdk = anthropic.AsyncAnthropic(
            api_key=api_key, timeout=timeout, max_retries=0, http_client=http_client
        )

    async def create(self, *, task: str, params: dict[str, Any]) -> LLMResponse:
        try:
            message = await self._sdk.messages.create(**params)
        except anthropic.APITimeoutError as exc:  # subclass of APIConnectionError: check first
            raise TransientLLMError(f"timeout: {exc}") from exc
        except anthropic.APIConnectionError as exc:
            raise TransientLLMError(f"connection error: {exc}") from exc
        except anthropic.APIStatusError as exc:
            detail = f"HTTP {exc.status_code}: {exc.message}"
            if exc.status_code in _RETRYABLE_STATUS or exc.status_code >= 500:
                raise TransientLLMError(detail) from exc
            raise LLMError(detail) from exc
        except (anthropic.AnthropicError, ValueError) as exc:
            # Anything else from the SDK, or a 200 whose body isn't JSON (ValueError covers
            # JSONDecodeError), must still surface as LLMError: callers can't catch SDK types,
            # and AIClient only logs failures that are LLMError.
            raise LLMError(f"invalid response: {type(exc).__name__}: {exc}") from exc
        if not isinstance(message, Message):  # we never pass stream=True
            raise LLMError(f"unexpected response type {type(message).__name__}")
        try:
            return _to_llm_response(message)
        except (TypeError, AttributeError, ValueError) as exc:
            # The SDK builds models without validation, so a 200 with the wrong JSON shape only
            # blows up here, when fields turn out to be None.
            raise LLMError(f"invalid response shape: {exc}") from exc


def _to_llm_response(message: Message) -> LLMResponse:
    usage = message.usage
    return LLMResponse(
        content=[block.model_dump() for block in message.content],
        stop_reason=message.stop_reason,
        usage=Usage(
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            cache_read_tokens=usage.cache_read_input_tokens or 0,
            cache_write_tokens=usage.cache_creation_input_tokens or 0,
        ),
    )


def compute_cost(usage: Usage, price: ModelPrice) -> Decimal:
    """USD cost of one response, from config prices (never hard-coded here)."""
    total = (
        usage.input_tokens * price.input
        + usage.output_tokens * price.output
        + usage.cache_read_tokens * price.cache_read
        + usage.cache_write_tokens * price.cache_write
    )
    return (total / _TOKENS_PER_PRICE_UNIT).quantize(_COST_QUANTUM)


class AIClient:
    def __init__(
        self,
        *,
        transport: LLMTransport,
        session_factory: SessionFactory,
        settings: Settings,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        now: Callable[[], datetime] = lambda: datetime.now(VN_TZ),
    ) -> None:
        # sleep/now are injectable so tests check backoff and "today" without waiting or mocking time.
        self._transport = transport
        self._session_factory = session_factory
        self.settings = settings
        self._sleep = sleep
        self._now = now

    async def call(
        self,
        *,
        task: str,
        model: str,
        system: str,
        messages: list[dict[str, Any]],
        prompt_version: str,
        max_tokens: int,
        tools: list[dict[str, Any]] | None = None,
        tool_choice: dict[str, Any] | None = None,
        cache_system: bool = False,
    ) -> LLMResponse:
        """Send one request (with retries) and log exactly one `ai_calls` row for it.

        Raises BudgetExceeded (nothing sent, nothing logged), or LLMError on failure (logged).
        """
        # Both checks happen before anything is sent: a call we can't price could silently
        # break the budget guard, and a call over budget must cost nothing.
        price = self._price_for(model)
        await self._check_budget()

        params = self._build_params(model, system, messages, max_tokens, tools, tool_choice, cache_system)
        # End-to-end latency, backoff sleeps included: it is what the user waits for (U11).
        started = time.monotonic()
        try:
            response = await self._send_with_retries(task, params)
        except LLMError as exc:
            await self._record(task, model, prompt_version, started, error=str(exc))
            raise
        await self._record(task, model, prompt_version, started, usage=response.usage, price=price)
        return response

    def _price_for(self, model: str) -> ModelPrice:
        price = self.settings.model_prices.get(model)
        if price is None:
            raise ValueError(f"no price configured for model {model!r}; add it to MODEL_PRICES")
        return price

    async def _check_budget(self) -> None:
        start_of_today = self._now().astimezone(VN_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        async with self._session_factory() as session:
            spent = await session.scalar(
                select(func.coalesce(func.sum(AiCall.cost_usd), 0)).where(AiCall.created_at >= start_of_today)
            )
        # str() first: Decimal(1.1) would carry float binary noise into the comparison.
        budget = Decimal(str(self.settings.ai_daily_budget_usd))
        if Decimal(spent or 0) >= budget:
            raise BudgetExceeded(f"AI budget for today used up: spent ${spent} of ${budget}")

    @staticmethod
    def _build_params(
        model: str,
        system: str,
        messages: list[dict[str, Any]],
        max_tokens: int,
        tools: list[dict[str, Any]] | None,
        tool_choice: dict[str, Any] | None,
        cache_system: bool,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"model": model, "max_tokens": max_tokens, "messages": messages}
        if cache_system:
            # Long, stable system prompts (instructions, profile) are re-read from cache at ~0.1×
            # the input price instead of being billed in full on every call.
            params["system"] = [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}]
        else:
            params["system"] = system
        if tools is not None:
            params["tools"] = tools
        if tool_choice is not None:
            params["tool_choice"] = tool_choice
        return params

    async def _send_with_retries(self, task: str, params: dict[str, Any]) -> LLMResponse:
        last_error: TransientLLMError | None = None
        for attempt in range(MAX_ATTEMPTS):
            if attempt > 0:
                delay = BACKOFF_SECONDS[attempt - 1]
                logger.warning("ai call %s retry %d in %ss after: %s", task, attempt, delay, last_error)
                await self._sleep(delay)
            try:
                return await self._transport.create(task=task, params=params)
            except TransientLLMError as exc:
                last_error = exc
        raise LLMError(
            f"{task}: gave up after {MAX_ATTEMPTS} attempts; last error: {last_error}"
        ) from last_error

    async def _record(
        self,
        task: str,
        model: str,
        prompt_version: str,
        started: float,
        *,
        usage: Usage | None = None,
        price: ModelPrice | None = None,
        error: str | None = None,
    ) -> None:
        usage = usage or Usage(input_tokens=0, output_tokens=0)
        row = AiCall(
            task=task,
            model=model,
            prompt_version=prompt_version,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            cache_read_tokens=usage.cache_read_tokens,
            cache_write_tokens=usage.cache_write_tokens,
            # A failed call returns no usage, so it is logged at $0 (the API doesn't bill those).
            cost_usd=compute_cost(usage, price) if price else Decimal(0),
            latency_ms=int((time.monotonic() - started) * 1000),
            success=error is None,
            error=error,
            created_at=self._now(),
        )
        # Own session + commit: the log must survive even if the caller's transaction rolls back
        # (e.g. the caller fails right after a paid call) — otherwise the budget undercounts.
        async with self._session_factory() as session:
            session.add(row)
            await session.commit()


@lru_cache
def get_ai_client() -> AIClient:
    """Process-wide client for services. Fails fast (on first use) if no API key is configured."""
    settings = get_settings()
    api_key = settings.anthropic_api_key.get_secret_value()
    if not api_key:
        raise LLMError("ANTHROPIC_API_KEY is not set")
    transport = AnthropicTransport(api_key=api_key, timeout=settings.ai_timeout_seconds)
    return AIClient(transport=transport, session_factory=get_sessionmaker(), settings=settings)
