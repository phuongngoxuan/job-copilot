"""Read and save the single user profile (T-020a).

Skills are normalized here, at write time, with the same normalizer the JD pipeline uses: a
profile skill "ReactJS" must equal the JD skill "react" or scoring (T-021) would never match it.
"""

import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import PROFILE_ID, Profile
from app.schemas.profile import ProfileIn, ProfileOut, SkillLevel
from app.services.skill_normalizer import ALIASES, normalize_one

logger = logging.getLogger(__name__)


async def get_profile(session: AsyncSession) -> ProfileOut:
    """The saved profile, or an empty one if the user has not saved yet (never 404)."""
    profile = await session.get(Profile, PROFILE_ID)
    if profile is None:
        return ProfileOut()
    return ProfileOut.model_validate(profile)


async def save_profile(session: AsyncSession, data: ProfileIn) -> ProfileOut:
    """Replace the whole profile (create it on first save)."""
    profile = await session.get(Profile, PROFILE_ID)
    if profile is None:
        profile = Profile(id=PROFILE_ID)
        session.add(profile)

    profile.full_cv_text = data.full_cv_text
    profile.skills = [skill.model_dump() for skill in _normalize_skills(data.skills)]
    profile.target_roles = data.target_roles
    profile.salary_expect_min = data.salary_expect_min
    profile.preferred_locations = data.preferred_locations
    profile.preferred_company_types = data.preferred_company_types
    profile.dealbreakers = data.dealbreakers
    await session.commit()
    # updated_at is set by the DB (onupdate=now()); reload it instead of reading a stale value.
    await session.refresh(profile)
    logger.info("profile saved: %d skills", len(profile.skills))
    return ProfileOut.model_validate(profile)


def skill_options() -> list[str]:
    """Canonical skill names for the UI's autocomplete, sorted."""
    return sorted(set(ALIASES.values()))


def _normalize_skills(skills: list[SkillLevel]) -> list[SkillLevel]:
    """Map aliases to canonical names; when two entries collapse into one, keep the higher level.

    Higher level wins because the duplicate is almost always the user typing the same skill
    twice under different spellings, and the later, more deliberate entry is not knowable.
    Order is first-seen so the form does not reshuffle after saving.
    """
    levels: dict[str, int] = {}
    for skill in skills:
        name = normalize_one(skill.name)
        levels[name] = max(levels.get(name, 0), skill.level)
    return [SkillLevel(name=name, level=level) for name, level in levels.items()]
