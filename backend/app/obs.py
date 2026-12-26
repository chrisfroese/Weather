"""Structured (JSON-lines) logging for observability.

No upstream data source. Every upstream API call is logged with source,
HTTP status, latency, and cache disposition (hit/miss/stale), per NFRs.
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Iterable
from typing import Any
from urllib.parse import quote, quote_plus

import httpx

REDACTED = "[redacted]"

_STANDARD_ATTRS = frozenset(logging.LogRecord("", 0, "", 0, "", (), None).__dict__.keys()) | {
    "message",
    "taskName",
}


def describe_http_error(exc: httpx.HTTPError) -> str:
    """Describe a failed request without its URL, which may contain an API key.

    str(exc) is not safe to show or store: httpx puts the full URL in it.
    """
    if isinstance(exc, httpx.HTTPStatusError):
        return f"HTTP {exc.response.status_code}"
    return type(exc).__name__


class JsonFormatter(logging.Formatter):
    """Formats records as JSON, replacing any known secret with REDACTED."""

    def __init__(self, secrets: Iterable[str] = ()) -> None:
        super().__init__()
        # A secret may appear raw, percent-encoded in a URL, or JSON-escaped.
        forms = {
            form
            for secret in secrets
            if secret
            for form in (
                secret,
                quote(secret),
                quote(secret, safe=""),
                quote_plus(secret),
                json.dumps(secret)[1:-1],
            )
        }
        self._secret_forms = sorted(forms, key=len, reverse=True)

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
        line = json.dumps(payload, default=str)
        for form in self._secret_forms:
            line = line.replace(form, REDACTED)
        return line


def setup_logging(level: str, secrets: Iterable[str] = ()) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter(secrets))
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level.upper())
    # These log full request URLs and headers, which can carry credentials
    # (including sensor tokens we can't redact by value). log_upstream and
    # sensor_poll already record each request.
    for name in ("httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)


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
