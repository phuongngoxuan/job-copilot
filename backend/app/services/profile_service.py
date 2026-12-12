"""Read and save the single user profile (T-020a).

Skills are normalized here, at write time, with the same normalizer the JD pipeline uses: a
profile skill "ReactJS" must equal the JD skill "react" or scoring (T-021) would never match it.
"""

import logging
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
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
    """Replace the whole profile (create it on first save).

    One INSERT … ON CONFLICT DO UPDATE instead of "read, then insert or update": two first saves
    arriving together (double-clicked "Lưu") would otherwise both try to INSERT id 1 and one
    would fail with a 500.
    """
    values: dict[str, Any] = {
        "full_cv_text": data.full_cv_text,
        "skills": _normalize_skills(data.skills),
        "target_roles": data.target_roles,
        "salary_expect_min": data.salary_expect_min,
        "preferred_locations": data.preferred_locations,
        "preferred_company_types": data.preferred_company_types,
        "dealbreakers": data.dealbreakers,
    }
    upsert = (
        insert(Profile)
        .values(id=PROFILE_ID, **values)
        .on_conflict_do_update(index_elements=[Profile.id], set_={**values, "updated_at": func.now()})
        .returning(Profile)
    )
    # populate_existing: if this session already loaded the profile, overwrite that stale copy
    # with the row RETURNING gives back instead of returning it unchanged from the identity map.
    stmt = select(Profile).from_statement(upsert).execution_options(populate_existing=True)
    profile = (await session.scalars(stmt)).one()
    result = ProfileOut.model_validate(profile)
    await session.commit()
    logger.info("profile saved: %d skills", len(result.skills))
    return result


def skill_options() -> list[str]:
    """Canonical skill names for the UI's autocomplete, sorted."""
    return sorted(set(ALIASES.values()))


def _normalize_skills(skills: list[SkillLevel]) -> list[dict[str, Any]]:
    """Map aliases to canonical names; when two entries collapse into one, keep the higher level.

    Higher level wins because the duplicate is almost always the user typing the same skill
    twice under different spellings, and the later, more deliberate entry is not knowable.
    Order is first-seen so the form does not reshuffle after saving.
    """
    levels: dict[str, int] = {}
    for skill in skills:
        name = normalize_one(skill.name)
        levels[name] = max(levels.get(name, 0), skill.level)
    return [{"name": name, "level": level} for name, level in levels.items()]
