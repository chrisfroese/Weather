"""Server-side response cache.

No upstream data source. Caches JSON-serializable upstream responses in
Redis (when REDIS_URL is set) or in memory with a persisted fallback file.
Entries are retained past their logical TTL so stale data can be served,
clearly flagged, when an upstream API is down.
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

# Logical freshness windows by data category (seconds), per project NFRs.
TTL: dict[str, int] = {
    "current": 5 * 60,
    "forecast": 30 * 60,
    "historical": 24 * 60 * 60,
    "static": 7 * 24 * 60 * 60,
}

# Physical retention past logical expiry, to serve stale data during outages.
RETENTION_SECONDS = 30 * 24 * 60 * 60


@dataclass
class CacheEntry:
    value: Any
    cached_at: float
    expires_at: float

    def is_fresh(self, now: float | None = None) -> bool:
        return (time.time() if now is None else now) < self.expires_at


class Cache(Protocol):
    async def get(self, key: str) -> CacheEntry | None: ...

    async def set(self, key: str, value: Any, ttl: float) -> None: ...


class MemoryCache:
    """In-memory cache with an optional JSON fallback file persisted on write.

    Single-process only; the fallback file lets cached data survive restarts
    when Redis is unavailable.
    """

    def __init__(
        self,
        fallback_path: Path | None = None,
        now: Callable[[], float] = time.time,
    ) -> None:
        self._entries: dict[str, CacheEntry] = {}
        self._path = fallback_path
        self._now = now
        self._lock = asyncio.Lock()
        if fallback_path is not None and fallback_path.exists():
            try:
                raw = json.loads(fallback_path.read_text(encoding="utf-8"))
                self._entries = {
                    key: CacheEntry(item["value"], item["cached_at"], item["expires_at"])
                    for key, item in raw.items()
                }
            except (OSError, ValueError, KeyError):
                self._entries = {}

    async def get(self, key: str) -> CacheEntry | None:
        return self._entries.get(key)

    async def set(self, key: str, value: Any, ttl: float) -> None:
        now = self._now()
        async with self._lock:
            self._entries[key] = CacheEntry(value, now, now + ttl)
            self._prune(now)
            self._persist()

    def _prune(self, now: float) -> None:
        cutoff = now - RETENTION_SECONDS
        for key in [k for k, e in self._entries.items() if e.cached_at < cutoff]:
            del self._entries[key]

    def _persist(self) -> None:
        if self._path is None:
            return
        payload = {
            key: {"value": e.value, "cached_at": e.cached_at, "expires_at": e.expires_at}
            for key, e in self._entries.items()
        }
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            self._path.write_text(json.dumps(payload), encoding="utf-8")
        except OSError:
            pass  # persistence is best-effort; the in-memory copy stays valid


class RedisCache:
    """Redis-backed cache storing entries as JSON with long physical expiry."""

    def __init__(self, url: str) -> None:
        import redis.asyncio as aioredis

        self._client: aioredis.Redis = aioredis.from_url(url)

    async def get(self, key: str) -> CacheEntry | None:
        raw = await self._client.get(key)
        if raw is None:
            return None
        try:
            item = json.loads(raw)
            return CacheEntry(item["value"], item["cached_at"], item["expires_at"])
        except (ValueError, KeyError):
            return None

    async def set(self, key: str, value: Any, ttl: float) -> None:
        now = time.time()
        payload = json.dumps({"value": value, "cached_at": now, "expires_at": now + ttl})
        await self._client.set(key, payload, ex=RETENTION_SECONDS)

    async def ping(self) -> bool:
        try:
            return bool(await self._client.ping())
        except Exception:
            return False
