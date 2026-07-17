"""Structured (JSON-lines) logging for observability.

No upstream data source. Every upstream API call is logged with source,
HTTP status, latency, and cache disposition (hit/miss/stale), per NFRs.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any

_STANDARD_ATTRS = frozenset(logging.LogRecord("", 0, "", 0, "", (), None).__dict__.keys()) | {
    "message",
    "taskName",
}


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z", time.localtime(record.created)),
            "level": record.levelname,
            "logger": record.name,
            "event": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            if key not in _STANDARD_ATTRS:
                payload[key] = value
        if record.exc_info and record.exc_info[0] is not None:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def setup_logging(level: str) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level.upper())


upstream_logger = logging.getLogger("upstream")


def log_upstream(
    source: str,
    url: str,
    status: int | None,
    latency_ms: float | None,
    cache: str,
) -> None:
    """cache is one of: hit | miss | stale | rate-limited."""
    upstream_logger.info(
        "upstream_request",
        extra={
            "source": source,
            "url": url,
            "status": status,
            "latency_ms": round(latency_ms, 1) if latency_ms is not None else None,
            "cache": cache,
        },
    )
