"""Response model for /api/stats/today — the 4 KPI cards of "Hôm nay" (ui-spec 4.1, T-028b)."""

from datetime import date

from pydantic import BaseModel


class TodaySummary(BaseModel):
    today: date  # Vietnam date the numbers were computed for (the page greets with it)
    new_since_yesterday: int  # JDs added since yesterday 00:00 Vietnam time
    very_good: int  # untriaged (status new) JDs scoring ≥ VERY_GOOD_SCORE
    upcoming_interviews: int  # applications in "interview" whose next date is today or later
    applied_this_week: int  # applications with applied_at in this Vietnam calendar week (Mon–Sun)
    apply_target_week: int
