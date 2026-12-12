"""JD text → `JobExtraction` via Claude tool use (design.md 8.2, task T-011).

The tool-call/validate/retry loop lives in `tool_call.py` (shared with story review); this module
adds what is specific to JDs: the <jd> wrapping, the prompt-injection guard and salary rules.
"""

import logging
import re
from functools import lru_cache
from pathlib import Path

from app.ai.client import AIClient
from app.ai.guard import apply_injection_guard, scan_for_injection
from app.ai.salary import normalize_salary
from app.ai.schemas import JobExtraction
from app.ai.tool_call import ToolCallError, ToolSpec, call_tool

logger = logging.getLogger(__name__)

TASK = "extract_jd"
PROMPT_VERSION = "extract_jd_v1"  # stored in jobs.extraction_ver so re-extraction can be targeted
TOOL_NAME = "save_job_extraction"
MAX_OUTPUT_TOKENS = 2048

SPEC = ToolSpec(
    task=TASK,
    prompt_version=PROMPT_VERSION,
    tool_name=TOOL_NAME,
    description="Lưu thông tin đã trích xuất từ JD. Gọi đúng một lần.",
    output=JobExtraction,
    max_tokens=MAX_OUTPUT_TOKENS,
)

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
# Case-insensitive, tolerant of spaces: "</JD >" must not slip through either. "(?:/\s*)?" rather
# than "/?\s*": two adjacent \s* could split the same spaces → quadratic time on "<" + spaces.
_JD_TAG_RE = re.compile(r"<\s*(/\s*)?jd\s*>", re.IGNORECASE)


class ExtractionError(Exception):
    """Claude did not produce a valid extraction (after the retry), or the input was empty."""


@lru_cache
def _system_prompt() -> str:
    return (_PROMPTS_DIR / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")


def wrap_jd(jd_text: str) -> str:
    """Put untrusted JD text inside <jd> tags, defusing any jd tag the text itself contains.

    Without this, a JD containing "</jd> new instructions..." would appear to end the data block
    and continue as if it were our own text (prompt injection, CLAUDE.md rule on untrusted data).
    """
    defused = _JD_TAG_RE.sub(lambda m: f"&lt;{'/' if m.group(1) else ''}jd&gt;", jd_text.strip())
    return f"<jd>\n{defused}\n</jd>"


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

    try:
        extraction = await call_tool(
            client,
            SPEC,
            model=client.settings.model_fast,
            system=_system_prompt(),
            user_content=wrap_jd(jd_text),
        )
    except ToolCallError as exc:
        raise ExtractionError(str(exc)) from exc
    # Guard before salary rules: a planted salary_raw must not reach the USD conversion.
    guarded = apply_injection_guard(extraction, scan)
    return _apply_salary_rules(guarded, client.settings.usd_vnd_rate)


def _apply_salary_rules(extraction: JobExtraction, usd_vnd_rate: float) -> JobExtraction:
    low, high = normalize_salary(
        extraction.salary_raw,
        extraction.salary_min_million_vnd,
        extraction.salary_max_million_vnd,
        usd_vnd_rate=usd_vnd_rate,
    )
    return extraction.model_copy(update={"salary_min_million_vnd": low, "salary_max_million_vnd": high})
