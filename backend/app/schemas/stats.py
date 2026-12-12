"""Response models for /api/stats — Market page (ui-spec 4.6, T-026a), AI cost, Salary (4.7, T-027a)."""

from datetime import date

from pydantic import BaseModel

MAX_TREND_SKILLS = 5
MAX_WEEKS = 52
MAX_COST_DAYS = 90


class SkillStat(BaseModel):
    skill: str
    # JDs in the window that require this skill.
    count: int
    # count / total_jobs (0–1); 0 when there are no JDs at all.
    share: float
    # In the user's profile — the chart colours owned skills differently.
    owned: bool


class SkillsStats(BaseModel):
    weeks: int
    since: date  # Monday of the first week in the window (Vietnam time)
    total_jobs: int
    skills: list[SkillStat]


class SkillTrendSeries(BaseModel):
    skill: str
    counts: list[int]  # one per entry of SkillTrend.weeks
    # count / JDs of that week; None for a week with no JD (0 % would be a lie, not a fact).
    shares: list[float | None]


class SkillTrend(BaseModel):
    weeks: list[date]  # Monday of each week, oldest first, every week listed (zeros included)
    totals: list[int]  # JDs per week
    series: list[SkillTrendSeries]


class CategoryCount(BaseModel):
    value: str
    count: int
    share: float


class CategoryStats(BaseModel):
    """Work mode or company type breakdown. Every known value is listed, zeros included."""

    total_jobs: int
    items: list[CategoryCount]


class LearnNextItem(BaseModel):
    skill: str
    count: int
    share: float
    # Share of the JDs scoring ≥ HIGH_SCORE that require it; None when no JD scores that high yet.
    high_score_share: float | None


class LearnNext(BaseModel):
    high_score_jobs: int
    items: list[LearnNextItem]


class SalaryBand(BaseModel):
    """P25/P50/P75 of JD salaries in million VND/month (T-027a). All None when n = 0."""

    level: str | None  # None = every level together
    n: int  # JDs with a concrete salary behind the numbers
    p25: int | None
    p50: int | None
    p75: int | None
    # n < LOW_CONFIDENCE_N: the UI warns "ít dữ liệu" instead of presenting it as a market price.
    low_confidence: bool


class SalaryStats(BaseModel):
    skill: str | None  # normalized skill filter, None = all JDs
    overall: SalaryBand
    levels: list[SalaryBand]  # only levels that have data, junior → senior order


class MyMarketRate(SalaryBand):
    profile_skills: int  # skills in the profile; 0 → nothing to match, n is 0
    # A JD counts when the user has at least this share of its required skills.
    min_skill_match: float


class AiCostDay(BaseModel):
    date: date
    calls: int
    failed: int
    cost_usd: float


class AiCostTask(BaseModel):
    task: str
    calls: int
    cost_usd: float


class AiCost(BaseModel):
    days: int
    total_calls: int
    total_usd: float
    by_day: list[AiCostDay]  # oldest first, every day listed (zeros included)
    by_task: list[AiCostTask]  # most expensive first
