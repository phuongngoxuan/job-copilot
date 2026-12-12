"""FastAPI entrypoint: `uv run uvicorn app.main:app`."""

import asyncio
import sys
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from app import __version__
from app.api import applications, health, jobs, profile, stats, stories
from app.core.config import get_settings
from app.core.logging import configure_logging, request_id_var

REQUEST_ID_HEADER = "X-Request-ID"

if sys.platform == "win32":
    # psycopg3's async mode (used by app/db/session.py) cannot run on Windows' default
    # ProactorEventLoop; this dev machine runs native Windows Postgres, not Linux/Docker, so
    # `uv run uvicorn` needs this switched before the event loop starts.
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


def create_app() -> FastAPI:
    configure_logging(get_settings().log_level)

    app = FastAPI(title="Job Copilot API", version=__version__)

    @app.middleware("http")
    async def request_id_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # Reuse the caller's id (e.g. from a proxy or the frontend) so logs can be correlated end to end.
        request_id = request.headers.get(REQUEST_ID_HEADER) or str(uuid.uuid4())
        token = request_id_var.set(request_id)
        try:
            response = await call_next(request)
        finally:
            request_id_var.reset(token)
        response.headers[REQUEST_ID_HEADER] = request_id
        return response

    app.include_router(health.router)
    app.include_router(jobs.router)
    app.include_router(profile.router)
    app.include_router(applications.router)
    app.include_router(stats.router)
    app.include_router(stories.router)
    for handlers in (jobs.EXCEPTION_HANDLERS, applications.EXCEPTION_HANDLERS, stories.EXCEPTION_HANDLERS):
        for exc_class, handler in handlers.items():
            app.add_exception_handler(exc_class, handler)
    return app


app = create_app()
