"""Builds the /health payload."""

from starlette.concurrency import run_in_threadpool

from app import __version__
from app.core.config import get_settings
from app.db.health import ping_database
from app.schemas.health import DbStatus, HealthResponse


async def get_health() -> HealthResponse:
    return HealthResponse(status="ok", version=__version__, db=await _database_status())


async def _database_status() -> DbStatus:
    database_url = get_settings().database_url
    if not database_url:
        return "unconfigured"
    # The SQLAlchemy driver is synchronous; running it in a thread keeps the event loop free.
    reachable = await run_in_threadpool(ping_database, database_url)
    return "ok" if reachable else "error"
