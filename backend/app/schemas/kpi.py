"""Response model for /api/stats/kpi — "Tiến độ của tôi" (ui-spec 4.11, design.md 16, T-028a)."""

from datetime import date
from typing import Literal

from pydantic import BaseModel

# The ids of design.md section 16; a Literal so the frontend's generated type lists them.
KpiKey = Literal["U1", "U2", "U3", "U4", "U5", "U6", "U7", "U8", "U9", "U10", "U11", "U12"]
MIN_KPI_WEEKS = 2  # a sparkline needs at least two points

# ratio is 0–1 (like every share in /api/stats); the UI formats it as a percentage.
KpiUnit = Literal["seconds", "ratio", "days", "count", "usd", "points"]
# not_tracked: the app does not collect this yet (eval, mock interview…), not "the value is 0".
KpiReason = Literal["insufficient_data", "not_tracked"]


class KpiItem(BaseModel):
    key: KpiKey
    # None ⇔ reason is set: the UI shows "chưa đủ dữ liệu" instead of a misleading number.
    value: float | None
    unit: KpiUnit
    target: float | None  # None = no target the app can check (e.g. U1 needs a hand-measured baseline)
    lower_is_better: bool
    met: bool | None  # None when value or target is None
    sample_size: int  # data points behind `value` (decisions, applications, calls…)
    reason: KpiReason | None
    # One value per Kpis.weeks entry (None = no data that week); [] for KPIs with no time series.
    weekly: list[float | None]


class Kpis(BaseModel):
    weeks: list[date]  # Monday of each week, oldest first (Vietnam time)
    items: list[KpiItem]  # always every KpiKey, U1 → U12
