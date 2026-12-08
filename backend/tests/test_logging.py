"""Tests for one-line JSON logging with request_id."""

import json
import logging

from app.core.logging import JsonFormatter, request_id_var


def _record(msg: str, *args: object, exc_info: bool = False) -> logging.LogRecord:
    import sys

    return logging.LogRecord(
        name="app.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=msg,
        args=args,
        exc_info=sys.exc_info() if exc_info else None,
    )


def test_log_line_is_single_line_json_with_required_keys() -> None:
    token = request_id_var.set("req-42")
    try:
        line = JsonFormatter().format(_record("hello %s\nworld", "there"))
    finally:
        request_id_var.reset(token)

    assert "\n" not in line
    data = json.loads(line)
    assert {"time", "level", "logger", "msg", "request_id"} <= data.keys()
    assert data["level"] == "INFO"
    assert data["logger"] == "app.test"
    assert data["msg"] == "hello there\nworld"
    assert data["request_id"] == "req-42"


def test_request_id_is_null_outside_a_request() -> None:
    data = json.loads(JsonFormatter().format(_record("background job")))

    assert data["request_id"] is None


def test_exception_is_included_on_the_same_line() -> None:
    try:
        raise ValueError("boom")
    except ValueError:
        line = JsonFormatter().format(_record("failed", exc_info=True))

    assert "\n" not in line
    assert "ValueError: boom" in json.loads(line)["exc_info"]


def test_configure_logging_installs_json_handler() -> None:
    from app.core.logging import configure_logging

    configure_logging("INFO")

    handlers = logging.getLogger().handlers
    assert any(isinstance(h.formatter, JsonFormatter) for h in handlers)
