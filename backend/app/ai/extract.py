"""JD text → `JobExtraction` via Claude tool use (design.md 8.2, task T-011).

Why tool use instead of "reply in JSON": with a forced `tool_choice` the API guarantees the reply is
a tool call whose input follows our JSON schema shape, so there is no prose/markdown to strip. The
values can still be wrong (e.g. level="rockstar"), so Pydantic validates them, and a failure is sent
back to Claude as an `is_error` tool_result once — the model sees exactly what to fix.
"""

import logging
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from app.ai.client import AIClient, LLMResponse
from app.ai.guard import apply_injection_guard, scan_for_injection
from app.ai.salary import normalize_salary
from app.ai.schemas import JobExtraction

logger = logging.getLogger(__name__)

TASK = "extract_jd"
PROMPT_VERSION = "extract_jd_v1"  # stored in jobs.extraction_ver so re-extraction can be targeted
TOOL_NAME = "save_job_extraction"
MAX_ATTEMPTS = 2  # first try + exactly one retry with the validation error (design 8.2)
MAX_OUTPUT_TOKENS = 2048

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
# Case-insensitive, tolerant of spaces: "</JD >" must not slip through either. "(?:/\s*)?" rather
# than "/?\s*": two adjacent \s* could split the same spaces → quadratic time on "<" + spaces.
_JD_TAG_RE = re.compile(r"<\s*(/\s*)?jd\s*>", re.IGNORECASE)


class ExtractionError(Exception):
    """Claude did not produce a valid extraction (after the retry), or the input was empty."""


@lru_cache
def _system_prompt() -> str:
    return (_PROMPTS_DIR / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")


def _tool_definition() -> dict[str, Any]:
    return {
        "name": TOOL_NAME,
        "description": "Lưu thông tin đã trích xuất từ JD. Gọi đúng một lần.",
        "input_schema": JobExtraction.model_json_schema(),
    }


def wrap_jd(jd_text: str) -> str:
    """Put untrusted JD text inside <jd> tags, defusing any jd tag the text itself contains.

    Without this, a JD containing "</jd> new instructions..." would appear to end the data block
    and continue as if it were our own text (prompt injection, CLAUDE.md rule on untrusted data).
    """
    defused = _JD_TAG_RE.sub(lambda m: f"&lt;{'/' if m.group(1) else ''}jd&gt;", jd_text.strip())
    return f"<jd>\n{defused}\n</jd>"


def _find_tool_call(response: LLMResponse) -> dict[str, Any] | None:
    for block in response.content:
        if block.get("type") == "tool_use" and block.get("name") == TOOL_NAME:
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
    first_message: dict[str, Any], tool_call: dict[str, Any], error: str
) -> list[dict[str, Any]]:
    """Replay the bad tool call and answer it with the error, so Claude fixes that exact call."""
    # Rebuilt with only the fields the API accepts: SDK dumps can carry extra None-valued keys.
    replayed = {"type": "tool_use", "id": tool_call["id"], "name": TOOL_NAME, "input": tool_call.get("input")}
    result = {"type": "tool_result", "tool_use_id": tool_call["id"], "content": error, "is_error": True}
    return [
        first_message,
        {"role": "assistant", "content": [replayed]},
        {"role": "user", "content": [result]},
    ]


async def extract_job(jd_text: str, client: AIClient) -> JobExtraction:
    """Extract structured fields from one JD. Salaries come back in million VND/month.

    Raises ExtractionError when the output is still invalid after one retry. LLMError/BudgetExceeded
    from the client propagate unchanged: the caller (T-013) saves the JD as `failed` either way.
    """
    if not jd_text.strip():
        raise ExtractionError("JD is empty")

    # Scanned before the call, applied after validation: the guard must not depend on the model
    # having noticed (or obeyed) anything (T-014).
    scan = scan_for_injection(jd_text)
    if scan.suspicious:
        # Quotes only, never the whole JD: logs must not become a second copy of untrusted text.
        logger.warning("extract_jd: possible prompt injection in JD: %s", scan.quotes)

    first_message: dict[str, Any] = {"role": "user", "content": wrap_jd(jd_text)}
    messages: list[dict[str, Any]] = [first_message]
    last_error = ""
    for attempt in range(1, MAX_ATTEMPTS + 1):
        response = await client.call(
            task=TASK,
            model=client.settings.model_fast,
            system=_system_prompt(),
            messages=messages,
            prompt_version=PROMPT_VERSION,
            max_tokens=MAX_OUTPUT_TOKENS,
            tools=[_tool_definition()],
            tool_choice={"type": "tool", "name": TOOL_NAME},
            # The instructions are far below the minimum cacheable prompt length, so caching
            # would only add a write surcharge without ever producing a cache hit.
            cache_system=False,
        )
        tool_call = _find_tool_call(response)
        if tool_call is None:
            # Nothing to attach a tool_result to, so just ask again from scratch.
            last_error = f"response has no {TOOL_NAME} call (stop_reason={response.stop_reason})"
            messages = [first_message]
        else:
            try:
                extraction = JobExtraction.model_validate(tool_call.get("input"))
            except ValidationError as exc:
                last_error = _format_validation_error(exc)
                messages = _retry_messages(first_message, tool_call, last_error)
            else:
                # Guard before salary rules: a planted salary_raw must not reach the USD conversion.
                guarded = apply_injection_guard(extraction, scan)
                return _apply_salary_rules(guarded, client.settings.usd_vnd_rate)
        logger.warning("extract_jd attempt %d/%d invalid: %s", attempt, MAX_ATTEMPTS, last_error)

    raise ExtractionError(f"invalid extraction after {MAX_ATTEMPTS} attempts: {last_error}")


def _apply_salary_rules(extraction: JobExtraction, usd_vnd_rate: float) -> JobExtraction:
    low, high = normalize_salary(
        extraction.salary_raw,
        extraction.salary_min_million_vnd,
        extraction.salary_max_million_vnd,
        usd_vnd_rate=usd_vnd_rate,
    )
    return extraction.model_copy(update={"salary_min_million_vnd": low, "salary_max_million_vnd": high})
