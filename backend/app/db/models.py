"""ORM models. Each table mirrors docs/design.md section 6."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AiCall(Base):
    """One row per `AIClient.call()` (not per retry attempt) — the source for cost tracking (U10)."""

    __tablename__ = "ai_calls"

    id: Mapped[int] = mapped_column(primary_key=True)
    task: Mapped[str] = mapped_column(String(40))
    model: Mapped[str] = mapped_column(String(40))
    prompt_version: Mapped[str | None] = mapped_column(String(30))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column(Integer, default=0)
    # Not in the original design table: cache writes are billed at a premium (~1.25× input), so
    # without this column the stored cost could not be re-derived/audited from the token counts.
    cache_write_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[Decimal] = mapped_column(Numeric(10, 6), default=Decimal(0))
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    success: Mapped[bool]
    error: Mapped[str | None] = mapped_column(Text)
    # Indexed: the budget guard sums today's cost before every single call.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
