"""STAR stories (T-030a): CRUD and the "Đánh giá story" review.

Raises domain exceptions (no HTTP here); `api/stories.py` maps them to status codes.
"""

import logging
from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, BudgetExceeded, LLMError
from app.ai.story_review import assess_story
from app.ai.tool_call import ToolCallError
from app.db.models import Story
from app.schemas.story import StoryIn, StoryIssue, StoryOut, StoryReview
from app.services import skill_normalizer

logger = logging.getLogger(__name__)

# Called lazily inside the try: building the real client raises LLMError when no API key is
# configured, and that must become the friendly 503 below, not a 500.
AIClientProvider = Callable[[], AIClient]

# A STAR answer should take about 2 minutes to say. Counted in space-separated words, which for
# Vietnamese are syllables; people speak roughly 150–180 of those per minute, so ~350 ≈ 2 minutes.
WORD_LIMIT = 350

MSG_BUDGET = "Hôm nay đã hết ngân sách AI. Thử đánh giá lại vào ngày mai."
MSG_AI_FAILED = "Không đánh giá được story lúc này. Thử lại sau ít phút."
MSG_MISSING_METRICS = "Chưa có số liệu cụ thể trong Result/Metrics (vd: giảm p95 từ 1.2s xuống 450ms)."
MSG_MISSING_ROLE = "Chưa rõ bạn tự làm gì — kể bằng 'tôi', không chỉ 'chúng tôi' hay 'team'."
MSG_TOO_LONG = "Story dài {count} từ (nên ≤ {limit}, khoảng 2 phút nói). Hãy cắt bớt Situation/Task."


class StoryServiceError(Exception):
    """Base for errors the API turns into a 4xx/5xx response; the message is user-facing."""


class StoryNotFoundError(StoryServiceError):
    def __init__(self, story_id: int) -> None:
        super().__init__(f"Không tìm thấy story #{story_id}.")
        self.story_id = story_id


class StoryReviewUnavailableError(StoryServiceError):
    """The AI review could not run (budget, outage, invalid output). Nothing was stored."""


async def create_story(session: AsyncSession, data: StoryIn) -> StoryOut:
    story = Story()
    _apply(story, data)
    session.add(story)
    await session.commit()
    logger.info("story %s created", story.id)
    return StoryOut.model_validate(story)


async def list_stories(session: AsyncSession) -> list[StoryOut]:
    """All stories (one user writes tens, not thousands — no paging), most recently edited first."""
    stmt = select(Story).order_by(Story.updated_at.desc(), Story.id.desc())
    return [StoryOut.model_validate(s) for s in (await session.scalars(stmt)).all()]


async def get_story(session: AsyncSession, story_id: int) -> StoryOut:
    return StoryOut.model_validate(await _load(session, story_id))


async def update_story(session: AsyncSession, story_id: int, data: StoryIn) -> StoryOut:
    story = await _load(session, story_id)
    _apply(story, data)
    await session.commit()
    # Re-read: updated_at is set by the DB (onupdate=now()), the in-memory copy would be stale.
    await session.refresh(story)
    return StoryOut.model_validate(story)


async def delete_story(session: AsyncSession, story_id: int) -> None:
    await session.delete(await _load(session, story_id))
    await session.commit()


async def review_story(session: AsyncSession, story_id: int, get_client: AIClientProvider) -> StoryReview:
    """Ask Claude whether the story has numbers and a personal role; count its length in code.

    Raises StoryNotFoundError, or StoryReviewUnavailableError (message for the user) when the AI
    step fails — the review is advice only, so it is never stored and the story never changed.
    """
    story = await _load(session, story_id)
    try:
        assessment = await assess_story(story, get_client())
    except BudgetExceeded as exc:  # subclass of LLMError: must be caught first
        logger.warning("story %s review: AI budget exceeded: %s", story_id, exc)
        raise StoryReviewUnavailableError(MSG_BUDGET) from exc
    except (LLMError, ToolCallError) as exc:
        logger.warning("story %s review failed: %s", story_id, exc)
        raise StoryReviewUnavailableError(MSG_AI_FAILED) from exc
    except ValueError as exc:
        # A config mistake (model_fast missing from MODEL_PRICES): logged loudly for the owner,
        # but the user still gets the "try later" message instead of a bare 500.
        logger.exception("story %s review: AI client misconfigured", story_id)
        raise StoryReviewUnavailableError(MSG_AI_FAILED) from exc

    word_count = count_words(story)
    issues: list[StoryIssue] = []
    if not assessment.has_metrics:
        issues.append(StoryIssue(kind="missing_metrics", message=MSG_MISSING_METRICS))
    if not assessment.has_personal_role:
        issues.append(StoryIssue(kind="missing_personal_role", message=MSG_MISSING_ROLE))
    if word_count > WORD_LIMIT:
        message = MSG_TOO_LONG.format(count=word_count, limit=WORD_LIMIT)
        issues.append(StoryIssue(kind="too_long", message=message))
    return StoryReview(
        issues=issues, suggestions=assessment.suggestions, word_count=word_count, word_limit=WORD_LIMIT
    )


def count_words(story: Story) -> int:
    """Words in the four STAR sections — what the user would actually say in the interview.

    Title, project and metrics are left out: they are labels, not part of the spoken answer.
    """
    sections = (story.situation, story.task, story.action, story.result)
    return sum(len(text.split()) for text in sections if text)


# ---- helpers ---------------------------------------------------------------------------------


def _apply(story: Story, data: StoryIn) -> None:
    story.project = data.project
    story.title = data.title
    story.situation = data.situation
    story.task = data.task
    story.action = data.action
    story.result = data.result
    story.metrics = data.metrics
    story.tech = skill_normalizer.normalize(data.tech)
    story.tags = data.tags


async def _load(session: AsyncSession, story_id: int) -> Story:
    story = await session.get(Story, story_id)
    if story is None:
        raise StoryNotFoundError(story_id)
    return story
