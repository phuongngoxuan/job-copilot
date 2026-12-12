"""Tests for app/ai/tool_call.py — the shared forced-tool-call + validate + one-retry loop."""

import pytest
from pydantic import BaseModel, ConfigDict

from app.ai.client import AIClient
from app.ai.tool_call import ToolCallError, ToolSpec, call_tool
from tests.conftest import FakeLLM, make_text_response, make_tool_response


class _Answer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: int


SPEC = ToolSpec(
    task="unit_task",
    prompt_version="unit_v1",
    tool_name="save_answer",
    description="test tool",
    output=_Answer,
    max_tokens=100,
)


async def _call(client: AIClient) -> _Answer:
    return await call_tool(
        client, SPEC, model=client.settings.model_fast, system="sys", user_content="<x>hi</x>"
    )


async def test_valid_tool_input_is_returned_validated(fake_llm: FakeLLM, fake_ai_client: AIClient) -> None:
    fake_llm.script(SPEC.task, [make_tool_response(SPEC.tool_name, {"value": 3})])

    assert await _call(fake_ai_client) == _Answer(value=3)
    params = fake_llm.calls[0][1]
    assert params["tool_choice"] == {"type": "tool", "name": "save_answer"}
    assert params["tools"][0]["input_schema"] == _Answer.model_json_schema()
    assert params["messages"] == [{"role": "user", "content": "<x>hi</x>"}]


async def test_invalid_input_is_sent_back_as_error_tool_result_once(
    fake_llm: FakeLLM, fake_ai_client: AIClient
) -> None:
    fake_llm.script(
        SPEC.task,
        [
            make_tool_response(SPEC.tool_name, {"value": "many"}, tool_id="toolu_bad"),
            make_tool_response(SPEC.tool_name, {"value": 7}),
        ],
    )

    assert await _call(fake_ai_client) == _Answer(value=7)
    retry = fake_llm.calls[1][1]["messages"]
    assert retry[1]["content"][0]["id"] == "toolu_bad"
    result = retry[2]["content"][0]
    assert result["is_error"] is True
    assert result["tool_use_id"] == "toolu_bad"
    assert "value" in result["content"]


async def test_still_invalid_after_retry_raises(fake_llm: FakeLLM, fake_ai_client: AIClient) -> None:
    fake_llm.script(SPEC.task, [make_text_response("no tool"), make_text_response("still no tool")])

    with pytest.raises(ToolCallError, match="save_answer"):
        await _call(fake_ai_client)
    # No tool call to answer → the retry starts again from the first message only.
    assert fake_llm.calls[1][1]["messages"] == [{"role": "user", "content": "<x>hi</x>"}]
