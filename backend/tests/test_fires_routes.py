"""Tests for fire routes with stubbed upstream clients."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


class FakeFIRMS:
    def __init__(self, keyed: bool = True) -> None:
        self.keyed = keyed

    async def hotspots(self, *args: Any, **kwargs: Any) -> FetchResult:
        if not self.keyed:
            raise UpstreamError("firms", "FIRMS_MAP_KEY is not configured")
        return ok([{"latitude": "39.1", "longitude": "-77.2", "frp": "12.4", "confidence": "n"}])


class FakeNIFC:
    async def current_incidents(self, *args: Any) -> FetchResult:
        return ok(
            {
                "features": [
                    {
                        "attributes": {
                            "IncidentName": "TEST FIRE",
                            "IncidentTypeCategory": "WF",
                            "PercentContained": 40,
                            "DiscoveryAcres": 120.5,
                            "FireDiscoveryDateTime": 1789000000000,
                            "POOState": "US-MD",
                        },
                        "geometry": {"x": -77.2, "y": 39.1},
                    }
                ]
            }
        )


class FakeNWS:
    async def alerts_active(self, point: Any = None, event: str | None = None) -> FetchResult:
        assert event == "Red Flag Warning,Fire Weather Watch"
        return ok({"features": [{"properties": {"event": "Red Flag Warning"}}]})


def override(**clients: Any) -> None:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(**clients)


def teardown_function() -> None:
    app.dependency_overrides.clear()


BBOX = {"west": -78, "south": 38, "east": -76, "north": 40}


def test_hotspots_returns_rows() -> None:
    override(firms=FakeFIRMS())
    with TestClient(app) as client:
        response = client.get("/fires/hotspots", params=BBOX)
    body = response.json()
    assert body["meta"]["source"] == "firms"
    assert body["data"][0]["frp"] == "12.4"


def test_hotspots_without_key_returns_502_with_hint() -> None:
    override(firms=FakeFIRMS(keyed=False))
    with TestClient(app) as client:
        response = client.get("/fires/hotspots", params=BBOX)
    assert response.status_code == 502
    assert "FIRMS_MAP_KEY" in response.json()["error"]


def test_incidents_slimmed() -> None:
    override(nifc=FakeNIFC())
    with TestClient(app) as client:
        response = client.get("/fires/incidents", params=BBOX)
    incident = response.json()["data"][0]
    assert incident["name"] == "TEST FIRE"
    assert incident["lat"] == 39.1
    assert incident["percent_contained"] == 40
    assert incident["acres"] == 120.5


def test_fire_alerts_filters_events() -> None:
    override(nws=FakeNWS())
    with TestClient(app) as client:
        response = client.get("/fires/alerts", params={"lat": 38.98, "lon": -76.94})
    assert response.json()["data"]["features"][0]["properties"]["event"] == "Red Flag Warning"
