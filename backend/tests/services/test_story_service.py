"""Tests for app/services/story_service.py (T-030a). Real test DB, Claude is `fake_llm`."""

from typing import Any

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.client import AIClient, BudgetExceeded, LLMError
from app.ai.story_review import TASK, TOOL_NAME
from app.db.models import Story
from app.schemas.story import StoryIn
from app.services import story_service
from app.services.story_service import (
    MSG_AI_FAILED,
    MSG_BUDGET,
    WORD_LIMIT,
    StoryNotFoundError,
    StoryReviewUnavailableError,
)
from tests.conftest import FakeLLM, make_text_response, make_tool_response


def _story_in(**overrides: Any) -> StoryIn:
    data: dict[str, Any] = {
        "project": "Shop API",
        "title": "Tối ưu API giảm latency 60%",
        "situation": "API đơn hàng chậm giờ cao điểm.",
        "task": "Tôi phụ trách giảm p95.",
        "action": "Tôi thêm cache Redis và index.",
        "result": "p95 từ 1.2s xuống 450ms.",
        "metrics": "p95 -60%",
        "tech": ["ReactJS", "Node.js", "react"],
        "tags": ["Performance", "performance ", "leadership"],
    }
    data.update(overrides)
    return StoryIn.model_validate(data)


def _assessment(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {"has_metrics": True, "has_personal_role": True, "suggestions": []}
    data.update(overrides)
    return data


async def test_create_normalizes_tech_and_tags_and_blank_sections(db_session: AsyncSession) -> None:
    story = await story_service.create_story(db_session, _story_in(task="   ", metrics=""))

    assert story.id > 0
    assert story.tech == ["react", "nodejs"]
    assert story.tags == ["performance", "leadership"]
    assert story.task is None
    assert story.metrics is None


async def test_list_returns_most_recently_edited_first(db_session: AsyncSession) -> None:
    first = await story_service.create_story(db_session, _story_in(title="A"))
    second = await story_service.create_story(db_session, _story_in(title="B"))

    # Same transaction → same now(); the id tie-break still gives newest first.
    ids = [s.id for s in await story_service.list_stories(db_session)]
    assert ids.index(second.id) < ids.index(first.id)


async def test_update_replaces_every_field(db_session: AsyncSession) -> None:
    created = await story_service.create_story(db_session, _story_in())

    updated = await story_service.update_story(
        db_session, created.id, _story_in(title="Mới", result=None, tech=[], tags=["conflict"])
    )

    assert updated.title == "Mới"
    assert updated.result is None
    assert updated.tech == []
    assert updated.tags == ["conflict"]
    assert (await story_service.get_story(db_session, created.id)).title == "Mới"


async def test_delete_removes_story(db_session: AsyncSession) -> None:
    created = await story_service.create_story(db_session, _story_in())

    await story_service.delete_story(db_session, created.id)

    assert await db_session.scalar(select(func.count()).select_from(Story)) == 0
    with pytest.raises(StoryNotFoundError):
        await story_service.get_story(db_session, created.id)


async def test_missing_story_raises_not_found(db_session: AsyncSession) -> None:
    with pytest.raises(StoryNotFoundError, match="#999999"):
        await story_service.get_story(db_session, 999_999)
    with pytest.raises(StoryNotFoundError):
        await story_service.update_story(db_session, 999_999, _story_in())
    with pytest.raises(StoryNotFoundError):
        await story_service.delete_story(db_session, 999_999)


async def test_review_good_story_has_no_issues(
    db_session: AsyncSession, fake_llm: FakeLLM, fake_ai_client: AIClient
) -> None:
    created = await story_service.create_story(db_session, _story_in())
    fake_llm.script(TASK, [make_tool_response(TOOL_NAME, _assessment(suggestions=["Nêu số đơn/ngày"]))])

    review = await story_service.review_story(db_session, created.id, lambda: fake_ai_client)

    assert review.issues == []
    assert review.suggestions == ["Nêu số đơn/ngày"]
    assert review.word_limit == WORD_LIMIT
    assert review.word_count == 7 + 5 + 6 + 5  # S+T+A+R only; title/metrics are not spoken


async def test_review_reports_each_missing_part(
    db_session: AsyncSession, fake_llm: FakeLLM, fake_ai_client: AIClient
) -> None:
    long_action = " ".join(["từ"] * (WORD_LIMIT + 1))
    created = await story_service.create_story(db_session, _story_in(action=long_action))
    fake_llm.script(
        TASK, [make_tool_response(TOOL_NAME, _assessment(has_metrics=False, has_personal_role=False))]
    )

    review = await story_service.review_story(db_session, created.id, lambda: fake_ai_client)

    assert [i.kind for i in review.issues] == ["missing_metrics", "missing_personal_role", "too_long"]
    assert str(WORD_LIMIT) in review.issues[2].message


async def test_review_does_not_change_the_story(
    db_session: AsyncSession, fake_llm: FakeLLM, fake_ai_client: AIClient
) -> None:
    created = await story_service.create_story(db_session, _story_in())
    fake_llm.script(TASK, [make_tool_response(TOOL_NAME, _assessment(has_metrics=False))])

    await story_service.review_story(db_session, created.id, lambda: fake_ai_client)

    assert await story_service.get_story(db_session, created.id) == created


@pytest.mark.parametrize(
    ("failure", "message"),
    [
        (BudgetExceeded("spent $1 of $1"), MSG_BUDGET),
        (LLMError("HTTP 400: bad"), MSG_AI_FAILED),
    ],
)
async def test_review_ai_failure_raises_user_message(
    db_session: AsyncSession, fake_llm: FakeLLM, fake_ai_client: AIClient, failure: Exception, message: str
) -> None:
    created = await story_service.create_story(db_session, _story_in())
    fake_llm.script(TASK, [failure])

    with pytest.raises(StoryReviewUnavailableError, match=message):
        await story_service.review_story(db_session, created.id, lambda: fake_ai_client)


async def test_review_invalid_output_twice_raises_user_message(
    db_session: AsyncSession, fake_llm: FakeLLM, fake_ai_client: AIClient
) -> None:
    created = await story_service.create_story(db_session, _story_in())
    fake_llm.script(TASK, [make_text_response("?"), make_text_response("?")])

    with pytest.raises(StoryReviewUnavailableError, match=MSG_AI_FAILED):
        await story_service.review_story(db_session, created.id, lambda: fake_ai_client)


async def test_review_without_api_key_raises_user_message(db_session: AsyncSession) -> None:
    created = await story_service.create_story(db_session, _story_in())

    def no_key() -> AIClient:
        raise LLMError("ANTHROPIC_API_KEY is not set")

    with pytest.raises(StoryReviewUnavailableError, match=MSG_AI_FAILED):
        await story_service.review_story(db_session, created.id, no_key)


async def test_review_unpriced_model_raises_user_message(
    db_session: AsyncSession, fake_ai_client: AIClient
) -> None:
    created = await story_service.create_story(db_session, _story_in())
    fake_ai_client.settings = fake_ai_client.settings.model_copy(update={"model_fast": "claude-unpriced"})

    with pytest.raises(StoryReviewUnavailableError, match=MSG_AI_FAILED):
        await story_service.review_story(db_session, created.id, lambda: fake_ai_client)


async def test_review_missing_story_raises_not_found(
    db_session: AsyncSession, fake_ai_client: AIClient
) -> None:
    with pytest.raises(StoryNotFoundError):
        await story_service.review_story(db_session, 999_999, lambda: fake_ai_client)
