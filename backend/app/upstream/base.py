"""Shared upstream HTTP client: caching, rate limiting, stale-if-error.

No single upstream data source — this is the base for every client in
app/upstream/. Behavior per project NFRs:

- Never make the same upstream request twice within its TTL (cache first).
- Enforce hard per-source rate limits; when limited, serve stale cache if
  available, otherwise fail closed with a helpful error.
- Respect upstream Cache-Control max-age (effective TTL = min(category TTL,
  max-age)); honor no-store.
- If the upstream errors, serve the last cached data flagged stale.
- Structured log line for every call: source, status, latency, cache state.
"""

from __future__ import annotations

import hashlib
import json
import re
import time
from dataclasses import dataclass
from typing import Any, ClassVar

import httpx

from app.cache import TTL, Cache
from app.config import Settings
from app.obs import describe_http_error, log_upstream
from app.ratelimit import RateLimiter, RateLimitExceeded

_MAX_AGE_RE = re.compile(r"max-age=(\d+)")


@dataclass
class FetchResult:
    data: Any
    cached_at: float
    stale: bool
    from_cache: bool

    @property
    def meta(self) -> dict[str, Any]:
        """Response envelope metadata surfaced to the frontend."""
        return {"cached_at": self.cached_at, "stale": self.stale, "from_cache": self.from_cache}


class UpstreamError(Exception):
    """Upstream failed and no cached data exists to fall back on."""

    def __init__(self, source: str, detail: str, status: int | None = None) -> None:
        self.source = source
        self.status = status
        super().__init__(f"Upstream '{source}' failed: {detail}")


class UpstreamClient:
    source: ClassVar[str] = ""
    base_url: ClassVar[str] = ""

    def __init__(
        self,
        http: httpx.AsyncClient,
        cache: Cache,
        limiter: RateLimiter,
        settings: Settings,
    ) -> None:
        self._http = http
        self._cache = cache
        self._limiter = limiter
        self._settings = settings

    def _headers(self) -> dict[str, str]:
        return {}

    def _validate(self, value: Any) -> None:
        """Reject payloads that are errors despite HTTP 200 (e.g. CO-OPS).

        Raise UpstreamError to trigger stale-if-error handling; the payload
        is then never cached.
        """

    async def get_json(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        *,
        ttl_category: str = "current",
        rate_key: str | None = None,
    ) -> FetchResult:
        return await self._get(
            path, params, ttl_category=ttl_category, rate_key=rate_key, as_json=True
        )

    async def get_text(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        *,
        ttl_category: str = "current",
        rate_key: str | None = None,
    ) -> FetchResult:
        return await self._get(
            path, params, ttl_category=ttl_category, rate_key=rate_key, as_json=False
        )

    async def _get(
        self,
        path: str,
        params: dict[str, Any] | None,
        *,
        ttl_category: str,
        rate_key: str | None,
        as_json: bool,
    ) -> FetchResult:
        url = self.base_url + path
        key = self._cache_key(url, params)
        entry = await self._cache.get(key)
        if entry is not None and entry.is_fresh():
            log_upstream(self.source, url, None, None, "hit")
            return FetchResult(entry.value, entry.cached_at, stale=False, from_cache=True)

        try:
            self._limiter.check(self.source, rate_key)
        except RateLimitExceeded:
            log_upstream(self.source, url, None, None, "rate-limited")
            if entry is not None:  # serve stale rather than exceed the hard limit
                return FetchResult(entry.value, entry.cached_at, stale=True, from_cache=True)
            raise

        started = time.perf_counter()
        try:
            response = await self._http.get(url, params=params, headers=self._headers())
            latency_ms = (time.perf_counter() - started) * 1000
            response.raise_for_status()
        except httpx.HTTPError as exc:
            latency_ms = (time.perf_counter() - started) * 1000
            status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
            log_upstream(self.source, url, status, latency_ms, "miss")
            if entry is not None:
                return FetchResult(entry.value, entry.cached_at, stale=True, from_cache=True)
            # "from None": the httpx error's message has the full URL, key included
            raise UpstreamError(self.source, describe_http_error(exc), status) from None

        value: Any = response.json() if as_json else response.text
        log_upstream(self.source, url, response.status_code, latency_ms, "miss")
        try:
            self._validate(value)
        except UpstreamError:
            if entry is not None:
                return FetchResult(entry.value, entry.cached_at, stale=True, from_cache=True)
            raise

        ttl = self._effective_ttl(ttl_category, response.headers.get("Cache-Control"))
        if ttl > 0:
            await self._cache.set(key, value, ttl)
        return FetchResult(value, time.time(), stale=False, from_cache=False)

    def _cache_key(self, url: str, params: dict[str, Any] | None) -> str:
        canonical = url + "?" + json.dumps(params or {}, sort_keys=True, default=str)
        return f"{self.source}:{hashlib.sha256(canonical.encode()).hexdigest()}"

    @staticmethod
    def _effective_ttl(ttl_category: str, cache_control: str | None) -> float:
        ttl = float(TTL[ttl_category])
        if cache_control:
            if "no-store" in cache_control:
                return 0.0
            match = _MAX_AGE_RE.search(cache_control)
            if match:
                ttl = min(ttl, float(match.group(1)))
        return ttl
