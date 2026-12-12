from typing import Literal

from pydantic import BaseModel

DbStatus = Literal["ok", "error", "unconfigured"]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    version: str
    db: DbStatus
