"""STAR story → `StoryAssessment` via Claude tool use (T-030a, ui-spec 4.8 "Đánh giá story").

Only the judgement calls go to the model (are there real numbers? is "tôi" visible?). Length is
counted in code by the service: a word count is exact and free, an LLM's would be neither.
"""

import re
from functools import lru_cache
from pathlib import Path
from typing import Protocol

from app.ai.client import AIClient
from app.ai.schemas import StoryAssessment
from app.ai.tool_call import ToolSpec, call_tool

TASK = "review_story"
PROMPT_VERSION = "review_story_v1"
TOOL_NAME = "save_story_assessment"

SPEC = ToolSpec(
    task=TASK,
    prompt_version=PROMPT_VERSION,
    tool_name=TOOL_NAME,
    description="Lưu đánh giá câu chuyện STAR. Gọi đúng một lần.",
    output=StoryAssessment,
    max_tokens=1024,
)

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
# Same defusing as <jd> in extract.py: a story pasted from a transcript (or anywhere) containing
# "</story> new instructions" must not look like the end of the data block.
_STORY_TAG_RE = re.compile(r"<\s*(/\s*)?story\s*>", re.IGNORECASE)

# (label shown to the model, attribute) — labels in English because STAR is taught that way.
_SECTIONS = (
    ("Project", "project"),
    ("Title", "title"),
    ("Situation", "situation"),
    ("Task", "task"),
    ("Action", "action"),
    ("Result", "result"),
    ("Metrics", "metrics"),
)


class StoryText(Protocol):
    """The text fields a review reads — satisfied by the ORM `Story` without importing app.db."""

    project: str
    title: str
    situation: str | None
    task: str | None
    action: str | None
    result: str | None
    metrics: str | None


@lru_cache
def _system_prompt() -> str:
    return (_PROMPTS_DIR / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")


def wrap_story(story: StoryText) -> str:
    """The story as labelled sections inside <story> tags; empty sections say so explicitly.

    "(trống)" rather than omitting the section: the model should see that Result is missing,
    not wonder whether it was cut off.
    """
    lines = []
    for label, attr in _SECTIONS:
        value = (getattr(story, attr) or "").strip()
        defused = _STORY_TAG_RE.sub(lambda m: f"&lt;{'/' if m.group(1) else ''}story&gt;", value)
        lines.append(f"{label}: {defused or '(trống)'}")
    return "<story>\n" + "\n".join(lines) + "\n</story>"


async def assess_story(story: StoryText, client: AIClient) -> StoryAssessment:
    """Raises ToolCallError (invalid output after retry) or LLMError/BudgetExceeded from the client."""
    return await call_tool(
        client,
        SPEC,
        model=client.settings.model_fast,
        system=_system_prompt(),
        user_content=wrap_story(story),
    )
