"""Database reachability check used by /health.

Deliberately does NOT use the shared pooled engine from `app/db/session.py`: a health check
must answer even when that pool is exhausted or the DB is hanging, so it opens its own
short-timeout connection instead of borrowing (and potentially waiting on) a pooled one.
"""

import logging

from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

logger = logging.getLogger(__name__)

# Short timeout so /health answers quickly even when the DB host is down.
CONNECT_TIMEOUT_SECONDS = 2


def ping_database(database_url: str) -> bool:
    """Return True if `SELECT 1` succeeds. Blocking: call it from a threadpool in async code."""
    engine = create_engine(database_url, connect_args={"connect_timeout": CONNECT_TIMEOUT_SECONDS})
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError:
        # Health checks must not raise; the reason goes to the log, the caller just sees "error".
        logger.warning("database ping failed", exc_info=True)
        return False
    finally:
        engine.dispose()
