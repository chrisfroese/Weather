"""Tests for the caching layer (MemoryCache + entry freshness semantics)."""

from pathlib import Path

import pytest

from app.cache import CacheEntry, MemoryCache


@pytest.mark.anyio
async def test_set_then_get_is_fresh() -> None:
    cache = MemoryCache()
    await cache.set("k", {"a": 1}, ttl=60)
    entry = await cache.get("k")
    assert entry is not None
    assert entry.value == {"a": 1}
    assert entry.is_fresh()


@pytest.mark.anyio
async def test_expired_entry_is_stale_but_retained() -> None:
    clock = {"t": 1000.0}
    cache = MemoryCache(now=lambda: clock["t"])
    await cache.set("k", "v", ttl=10)
    clock["t"] += 11
    entry = await cache.get("k")
    assert entry is not None, "stale entries must be retained for outage fallback"
    assert not entry.is_fresh(clock["t"])


@pytest.mark.anyio
async def test_persistence_roundtrip(tmp_path: Path) -> None:
    path = tmp_path / "fallback.json"
    cache = MemoryCache(fallback_path=path)
    await cache.set("k", [1, 2, 3], ttl=60)

    reloaded = MemoryCache(fallback_path=path)
    entry = await reloaded.get("k")
    assert entry is not None
    assert entry.value == [1, 2, 3]


@pytest.mark.anyio
async def test_corrupt_fallback_file_is_ignored(tmp_path: Path) -> None:
    path = tmp_path / "fallback.json"
    path.write_text("{not json", encoding="utf-8")
    cache = MemoryCache(fallback_path=path)
    assert await cache.get("k") is None


def test_entry_freshness_boundary() -> None:
    entry = CacheEntry(value="v", cached_at=0.0, expires_at=100.0)
    assert entry.is_fresh(99.9)
    assert not entry.is_fresh(100.0)
