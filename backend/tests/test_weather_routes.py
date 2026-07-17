"""Tests for weather and alerts routes with stubbed upstream clients."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


POINTS = {
    "properties": {
        "gridId": "LWX",
        "gridX": 96,
        "gridY": 71,
        "relativeLocation": {"properties": {"state": "MD"}},
    }
}


class FakeNWS:
    def __init__(self, broken: bool = False) -> None:
        self.broken = broken

    async def points(self, lat: float, lon: float) -> FetchResult:
        if self.broken:
            raise UpstreamError("nws", "down")
        return ok(POINTS)

    async def stations(self, office: str, gx: int, gy: int) -> FetchResult:
        return ok(
            {
                "features": [
                    {"properties": {"stationIdentifier": "KCGS", "name": "College Park Airport"}}
                ]
            }
        )

    async def latest_observation(self, station_id: str) -> FetchResult:
        return ok({"properties": {"temperature": {"value": 21.0}, "station": station_id}})

    async def forecast(self, office: str, gx: int, gy: int) -> FetchResult:
        return ok({"properties": {"periods": [{"name": "Tonight", "temperature": 68}]}})

    async def forecast_hourly(self, office: str, gx: int, gy: int) -> FetchResult:
        return ok({"properties": {"periods": []}})

    async def alerts_active(self, point: Any = None, area: Any = None) -> FetchResult:
        return ok({"features": [{"properties": {"event": "Flood Watch", "areaDesc": str(area)}}]})


class FakeOpenMeteo:
    async def forecast(self, lat: float, lon: float, **kwargs: Any) -> FetchResult:
        return ok({"current": {"temperature_2m": 20.5}})


def client_with(nws: FakeNWS) -> TestClient:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(
        nws=nws, open_meteo=FakeOpenMeteo()
    )
    return TestClient(app)


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_current_uses_nws_chain() -> None:
    with client_with(FakeNWS()) as client:
        response = client.get("/weather/current", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert response.status_code == 200
    assert body["meta"]["source"] == "nws"
    assert body["meta"]["station"] == "College Park Airport"
    assert body["data"]["properties"]["temperature"]["value"] == 21.0


def test_current_falls_back_to_open_meteo() -> None:
    with client_with(FakeNWS(broken=True)) as client:
        response = client.get("/weather/current", params={"lat": 48.85, "lon": 2.35})
    body = response.json()
    assert response.status_code == 200
    assert body["meta"]["source"] == "open-meteo"
    assert body["data"]["current"]["temperature_2m"] == 20.5


def test_forecast_nws() -> None:
    with client_with(FakeNWS()) as client:
        response = client.get("/weather/forecast", params={"lat": 38.98, "lon": -76.94})
    assert response.json()["data"]["properties"]["periods"][0]["name"] == "Tonight"


def test_alerts_region_resolves_state() -> None:
    with client_with(FakeNWS()) as client:
        response = client.get("/alerts/region", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert body["meta"]["area"] == "MD"
    assert body["data"]["features"][0]["properties"]["event"] == "Flood Watch"


def test_alerts_active_point() -> None:
    with client_with(FakeNWS()) as client:
        response = client.get("/alerts/active", params={"lat": 38.98, "lon": -76.94})
    assert response.status_code == 200
    assert len(response.json()["data"]["features"]) == 1
