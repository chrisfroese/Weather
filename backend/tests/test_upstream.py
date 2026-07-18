"""Tests for the shared upstream client: cache-first, stale-if-error,
rate-limit fail-closed, and Cache-Control handling."""

from typing import Any, ClassVar

import httpx
import pytest

from app.cache import MemoryCache
from app.config import Settings
from app.ratelimit import RateLimiter, RateLimitExceeded, Rule
from app.upstream.base import UpstreamClient, UpstreamError


class DummyClient(UpstreamClient):
    source: ClassVar[str] = "dummy"
    base_url: ClassVar[str] = "https://upstream.test"


class Upstream:
    """Configurable fake upstream tracking how many requests reach it."""

    def __init__(self) -> None:
        self.calls = 0
        self.status = 200
        self.headers: dict[str, str] = {}

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        return httpx.Response(self.status, json={"n": self.calls}, headers=self.headers)


def make_client(
    upstream: Upstream, rules: dict[str, list[Rule]] | None = None
) -> tuple[DummyClient, MemoryCache]:
    cache = MemoryCache()
    http = httpx.AsyncClient(transport=httpx.MockTransport(upstream.handler))
    limiter = RateLimiter(rules=rules if rules is not None else {})
    return DummyClient(http, cache, limiter, Settings()), cache


@pytest.mark.anyio
async def test_second_call_within_ttl_hits_cache_not_upstream() -> None:
    upstream = Upstream()
    client, _ = make_client(upstream)
    first = await client.get_json("/data")
    second = await client.get_json("/data")
    assert upstream.calls == 1, "identical request within TTL must not hit upstream twice"
    assert not first.from_cache and second.from_cache
    assert second.data == first.data
    assert not second.stale


@pytest.mark.anyio
async def test_distinct_params_are_distinct_cache_entries() -> None:
    upstream = Upstream()
    client, _ = make_client(upstream)
    await client.get_json("/data", {"q": 1})
    await client.get_json("/data", {"q": 2})
    assert upstream.calls == 2


@pytest.mark.anyio
async def test_upstream_error_serves_stale_cache() -> None:
    upstream = Upstream()
    client, cache = make_client(upstream)
    await client.get_json("/data")
    # expire the entry, then break the upstream
    for entry in cache._entries.values():
        entry.expires_at = 0.0
    upstream.status = 500
    result = await client.get_json("/data")
    assert result.stale and result.from_cache
    assert result.data == {"n": 1}


@pytest.mark.anyio
async def test_upstream_error_without_cache_raises() -> None:
    upstream = Upstream()
    upstream.status = 503
    client, _ = make_client(upstream)
    with pytest.raises(UpstreamError) as exc_info:
        await client.get_json("/data")
    assert exc_info.value.status == 503


@pytest.mark.anyio
async def test_rate_limit_fails_closed_without_cache() -> None:
    upstream = Upstream()
    rules = {"dummy": [Rule(1, 60)]}
    client, _ = make_client(upstream, rules)
    await client.get_json("/a")
    with pytest.raises(RateLimitExceeded):
        await client.get_json("/b")  # different resource, same source window
    assert upstream.calls == 1, "hard limit must never be exceeded"


@pytest.mark.anyio
async def test_rate_limit_serves_stale_when_cached() -> None:
    upstream = Upstream()
    rules = {"dummy": [Rule(1, 60)]}
    client, cache = make_client(upstream, rules)
    await client.get_json("/a")
    for entry in cache._entries.values():
        entry.expires_at = 0.0
    result = await client.get_json("/a")
    assert result.stale and result.from_cache
    assert upstream.calls == 1


@pytest.mark.anyio
async def test_cache_control_no_store_is_respected() -> None:
    upstream = Upstream()
    upstream.headers = {"Cache-Control": "no-store"}
    client, _ = make_client(upstream)
    await client.get_json("/data")
    await client.get_json("/data")
    assert upstream.calls == 2


@pytest.mark.anyio
async def test_cache_control_max_age_caps_ttl() -> None:
    assert UpstreamClient._effective_ttl("forecast", "public, max-age=60") == 60.0
    assert UpstreamClient._effective_ttl("current", "max-age=99999") == 300.0
    assert UpstreamClient._effective_ttl("current", None) == 300.0


class ValidatingClient(DummyClient):
    def _validate(self, value: object) -> None:
        if isinstance(value, dict) and "error" in value:
            raise UpstreamError(self.source, "error body")


@pytest.mark.anyio
async def test_validate_rejects_error_body_and_serves_stale() -> None:
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(200, json={"good": True})
        return httpx.Response(200, json={"error": {"message": "nope"}})

    cache = MemoryCache()
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = ValidatingClient(http, cache, RateLimiter(rules={}), Settings())
    first = await client.get_json("/data")
    assert first.data == {"good": True}
    for entry in cache._entries.values():
        entry.expires_at = 0.0
    second = await client.get_json("/data")
    assert second.stale and second.data == {"good": True}, "error body must not replace cache"


@pytest.mark.anyio
async def test_validate_raises_without_cache() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"error": {"message": "nope"}})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = ValidatingClient(http, MemoryCache(), RateLimiter(rules={}), Settings())
    with pytest.raises(UpstreamError):
        await client.get_json("/data")


@pytest.mark.anyio
async def test_get_text_returns_raw_body() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="a,b\n1,2\n")

    cache = MemoryCache()
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = DummyClient(http, cache, RateLimiter(rules={}), Settings())
    result: Any = await client.get_text("/csv")
    assert result.data == "a,b\n1,2\n"
