from fastapi import APIRouter

from app.schemas.health import HealthResponse
from app.services.health import get_health

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> HealthResponse:
    # Always 200 while the process is up; a broken DB is reported in the body, not as a 5xx,
    # so a container orchestrator does not restart the API just because Postgres is down.
    return await get_health()
