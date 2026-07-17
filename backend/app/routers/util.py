"""Router helpers. No upstream data source."""

from __future__ import annotations

from typing import Any

from app.upstream.base import FetchResult


def envelope(result: FetchResult, source: str, **extra: Any) -> dict[str, Any]:
    """Standard response envelope: data + cache metadata + originating source."""
    return {"data": result.data, "meta": {**result.meta, "source": source, **extra}}
