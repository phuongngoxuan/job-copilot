"""Unit tests for profile_service (T-020a): single-row profile, normalization on save."""

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Profile
from app.schemas.profile import ProfileIn, SkillOut
from app.services import profile_service


def _profile_in(**overrides: object) -> ProfileIn:
    data: dict[str, object] = {
        "full_cv_text": "Node.js/React dev, 4 năm kinh nghiệm.",
        "skills": [{"name": "React", "level": 4}, {"name": "python", "level": 2}],
        "target_roles": ["backend", "ai engineer"],
        "salary_expect_min": 35,
        "preferred_locations": ["Cầu Giấy", "remote"],
        "preferred_company_types": ["product"],
        "dealbreakers": ["làm thứ 7 bắt buộc"],
    }
    data.update(overrides)
    return ProfileIn.model_validate(data)


async def test_get_without_saved_profile_returns_empty_profile(db_session: AsyncSession) -> None:
    profile = await profile_service.get_profile(db_session)

    assert profile.skills == []
    assert profile.salary_expect_min is None
    assert profile.updated_at is None


async def test_save_then_get_round_trips(db_session: AsyncSession) -> None:
    await profile_service.save_profile(db_session, _profile_in())

    profile = await profile_service.get_profile(db_session)

    assert profile.full_cv_text == "Node.js/React dev, 4 năm kinh nghiệm."
    assert profile.skills == [SkillOut(name="react", level=4), SkillOut(name="python", level=2)]
    assert profile.target_roles == ["backend", "ai engineer"]
    assert profile.salary_expect_min == 35
    assert profile.preferred_locations == ["Cầu Giấy", "remote"]
    assert profile.preferred_company_types == ["product"]
    assert profile.dealbreakers == ["làm thứ 7 bắt buộc"]
    assert profile.updated_at is not None


async def test_second_save_replaces_the_single_row(db_session: AsyncSession) -> None:
    await profile_service.save_profile(db_session, _profile_in())
    await profile_service.save_profile(db_session, _profile_in(salary_expect_min=40, dealbreakers=[]))

    count = await db_session.scalar(select(func.count()).select_from(Profile))
    profile = await profile_service.get_profile(db_session)

    assert count == 1
    assert profile.salary_expect_min == 40
    assert profile.dealbreakers == []


async def test_skills_are_normalized_and_duplicates_keep_highest_level(db_session: AsyncSession) -> None:
    saved = await profile_service.save_profile(
        db_session,
        _profile_in(
            skills=[
                {"name": "ReactJS", "level": 3},
                {"name": "  Node.js ", "level": 4},
                {"name": "react.js", "level": 5},
            ]
        ),
    )

    assert saved.skills == [SkillOut(name="react", level=5), SkillOut(name="nodejs", level=4)]


async def test_skill_name_that_grows_when_lowercased_is_saved(db_session: AsyncSession) -> None:
    # "İ".lower() is 2 code points: the length cap applies to user input, and the normalized
    # name must not be re-validated against it (that would turn valid input into a 500).
    saved = await profile_service.save_profile(
        db_session, _profile_in(skills=[{"name": "İ" * 40, "level": 3}])
    )

    assert saved.skills[0].level == 3


def test_text_lists_are_trimmed_and_deduplicated_ignoring_case() -> None:
    data = _profile_in(preferred_locations=[" Cầu Giấy ", "", "cầu giấy", "remote", "Remote"])

    assert data.preferred_locations == ["Cầu Giấy", "remote"]


@pytest.mark.parametrize("salary", [0, -5])
def test_salary_must_be_positive(salary: int) -> None:
    with pytest.raises(ValidationError):
        _profile_in(salary_expect_min=salary)


@pytest.mark.parametrize("level", [0, 6])
def test_skill_level_must_be_1_to_5(level: int) -> None:
    with pytest.raises(ValidationError):
        _profile_in(skills=[{"name": "react", "level": level}])


def test_blank_skill_name_is_rejected() -> None:
    with pytest.raises(ValidationError):
        _profile_in(skills=[{"name": "   ", "level": 3}])


def test_skill_options_are_sorted_canonical_names() -> None:
    options = profile_service.skill_options()

    assert options == sorted(set(options))
    assert "react" in options
    assert "reactjs" not in options  # an alias, not a canonical name
