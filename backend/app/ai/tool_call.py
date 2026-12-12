"""One forced tool call whose input is validated by a Pydantic model, with one corrective retry.

Shared by every "Claude fills a structured form" task (JD extraction T-011, story review T-030a).
Why tool use instead of "reply in JSON": with a forced `tool_choice` the API guarantees the reply is
a tool call whose input follows our JSON schema shape, so there is no prose/markdown to strip. The
values can still be wrong (e.g. level="rockstar"), so Pydantic validates them, and a failure is sent
back to Claude as an `is_error` tool_result once — the model sees exactly what to fix.
"""

import logging
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, ValidationError

from app.ai.client import AIClient, LLMResponse

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 2  # first try + exactly one retry with the validation error (design 8.2)


class ToolCallError(Exception):
    """Claude did not produce a valid tool call, even after the retry."""


@dataclass(frozen=True)
class ToolSpec[T: BaseModel]:
    """What to ask for: the tool Claude must call and the model that validates its input.

    The same Pydantic model is both the tool's `input_schema` and the validator, so the schema
    Claude is told to follow and the check applied to its answer can never drift apart.
    """

    task: str
    prompt_version: str
    tool_name: str
    description: str
    output: type[T]
    max_tokens: int


def _tool_definition(spec: ToolSpec[Any]) -> dict[str, Any]:
    return {
        "name": spec.tool_name,
        "description": spec.description,
        "input_schema": spec.output.model_json_schema(),
    }


def _find_tool_call(response: LLMResponse, tool_name: str) -> dict[str, Any] | None:
    for block in response.content:
        if block.get("type") == "tool_use" and block.get("name") == tool_name:
            return block
    return None


def _format_validation_error(exc: ValidationError) -> str:
    # Field path + message only: echoing the whole input back would waste tokens.
    lines = []
    for err in exc.errors(include_url=False):
        where = ".".join(str(part) for part in err["loc"]) or "(whole object)"
        lines.append(f"{where}: {err['msg']}")
    return "Dữ liệu không hợp lệ, hãy sửa và gọi lại tool:\n" + "\n".join(lines)


def _retry_messages(
    first_message: dict[str, Any], tool_name: str, tool_call: dict[str, Any], error: str
) -> list[dict[str, Any]]:
    """Replay the bad tool call and answer it with the error, so Claude fixes that exact call."""
    # Rebuilt with only the fields the API accepts: SDK dumps can carry extra None-valued keys.
    replayed = {"type": "tool_use", "id": tool_call["id"], "name": tool_name, "input": tool_call.get("input")}
    result = {"type": "tool_result", "tool_use_id": tool_call["id"], "content": error, "is_error": True}
    return [
        first_message,
        {"role": "assistant", "content": [replayed]},
        {"role": "user", "content": [result]},
    ]


async def call_tool[T: BaseModel](
    client: AIClient, spec: ToolSpec[T], *, model: str, system: str, user_content: str
) -> T:
    """Send `user_content`, force a call to `spec.tool_name`, return its validated input.

    Raises ToolCallError when the output is still invalid after one retry. LLMError/BudgetExceeded
    from the client propagate unchanged — callers decide what an AI outage means for them.
    """
    first_message: dict[str, Any] = {"role": "user", "content": user_content}
    messages: list[dict[str, Any]] = [first_message]
    last_error = ""
    for attempt in range(1, MAX_ATTEMPTS + 1):
        response = await client.call(
            task=spec.task,
            model=model,
            system=system,
            messages=messages,
            prompt_version=spec.prompt_version,
            max_tokens=spec.max_tokens,
            tools=[_tool_definition(spec)],
            tool_choice={"type": "tool", "name": spec.tool_name},
            # Our instructions are far below the minimum cacheable prompt length, so caching
            # would only add a write surcharge without ever producing a cache hit.
            cache_system=False,
        )
        tool_call = _find_tool_call(response, spec.tool_name)
        if tool_call is None:
            # Nothing to attach a tool_result to, so just ask again from scratch.
            last_error = f"response has no {spec.tool_name} call (stop_reason={response.stop_reason})"
            messages = [first_message]
        else:
            try:
                return spec.output.model_validate(tool_call.get("input"))
            except ValidationError as exc:
                last_error = _format_validation_error(exc)
                messages = _retry_messages(first_message, spec.tool_name, tool_call, last_error)
        logger.warning("%s attempt %d/%d invalid: %s", spec.task, attempt, MAX_ATTEMPTS, last_error)

    raise ToolCallError(f"invalid {spec.task} output after {MAX_ATTEMPTS} attempts: {last_error}")
