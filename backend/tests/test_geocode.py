"""Tests for the geocoding routes (Nominatim stubbed out)."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult


class FakeNominatim:
    async def search(self, query: str, limit: int = 5) -> FetchResult:
        return FetchResult(
            [{"display_name": f"Result for {query}", "lat": "38.98", "lon": "-76.94"}],
            time.time(),
            stale=False,
            from_cache=False,
        )

    async def reverse(self, lat: float, lon: float) -> FetchResult:
        return FetchResult(
            {"display_name": f"Near {lat},{lon}"}, time.time(), stale=False, from_cache=True
        )


def fake_state() -> Any:
    return SimpleNamespace(nominatim=FakeNominatim())


def test_search_returns_envelope() -> None:
    app.dependency_overrides[get_state] = fake_state
    try:
        with TestClient(app) as client:
            response = client.get("/geocode/search", params={"q": "College Park"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200
    body = response.json()
    assert body["data"][0]["display_name"] == "Result for College Park"
    assert body["meta"]["stale"] is False


def test_search_rejects_short_query() -> None:
    app.dependency_overrides[get_state] = fake_state
    try:
        with TestClient(app) as client:
            response = client.get("/geocode/search", params={"q": "a"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 422


def test_reverse_validates_range() -> None:
    app.dependency_overrides[get_state] = fake_state
    try:
        with TestClient(app) as client:
            good = client.get("/geocode/reverse", params={"lat": 38.98, "lon": -76.94})
            bad = client.get("/geocode/reverse", params={"lat": 999, "lon": 0})
    finally:
        app.dependency_overrides.clear()
    assert good.status_code == 200
    assert good.json()["meta"]["from_cache"] is True
    assert bad.status_code == 422
