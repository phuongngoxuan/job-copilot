"""One-line JSON logging with a per-request id.

One JSON object per line is easy to grep locally and to ingest into any log tool later,
and the request_id lets us follow every log line produced while serving one request.
"""

import json
import logging
from contextvars import ContextVar
from datetime import UTC, datetime

# A ContextVar (not a global) because concurrent async requests each need their own value.
request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "time": datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
            "request_id": request_id_var.get(),
        }
        if record.exc_info:
            payload["exc_info"] = self.formatException(record.exc_info)
        # json.dumps escapes newlines inside strings, so a multi-line message or traceback stays on one line.
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())

    root = logging.getLogger()
    # Replace rather than append so calling this twice (e.g. app reload, tests) does not duplicate lines.
    root.handlers = [handler]
    root.setLevel(level)

    # Uvicorn installs its own plain-text handlers; route its logs through the root JSON handler instead.
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uvicorn_logger = logging.getLogger(name)
        uvicorn_logger.handlers = []
        uvicorn_logger.propagate = True
