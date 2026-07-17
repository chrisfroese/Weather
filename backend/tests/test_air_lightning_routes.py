"""Tests for air-quality and lightning routes."""

import time
from types import SimpleNamespace
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.deps import get_state
from app.lightning import Flash, GLMWorker
from app.main import app
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


class FakeAirNow:
    def __init__(self, broken: bool) -> None:
        self.broken = broken

    async def current_observations(self, lat: float, lon: float, distance: int = 25) -> FetchResult:
        if self.broken:
            raise UpstreamError("airnow", "AIRNOW_API_KEY is not configured")
        return ok([{"ParameterName": "PM2.5", "AQI": 42, "Category": {"Name": "Good"}}])


class FakeOpenMeteoAir:
    async def current(self, lat: float, lon: float) -> FetchResult:
        return ok({"current": {"us_aqi": 55, "pm2_5": 12.0}})


def override(**clients: Any) -> None:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(**clients)


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_air_current_uses_airnow() -> None:
    override(airnow=FakeAirNow(broken=False), open_meteo_air=FakeOpenMeteoAir())
    with TestClient(app) as client:
        response = client.get("/air/current", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert body["meta"]["source"] == "airnow"
    assert body["data"][0]["AQI"] == 42


def test_air_current_falls_back_without_key() -> None:
    override(airnow=FakeAirNow(broken=True), open_meteo_air=FakeOpenMeteoAir())
    with TestClient(app) as client:
        response = client.get("/air/current", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert body["meta"]["source"] == "open-meteo"
    assert body["data"]["current"]["us_aqi"] == 55


def test_lightning_flashes_bbox() -> None:
    worker = GLMWorker(httpx.AsyncClient())
    worker.add_flashes([Flash(time.time() - 60, 39.0, -76.9, 2e-14)])
    worker.last_poll_ok = time.time()
    override(glm_worker=worker)
    with TestClient(app) as client:
        response = client.get(
            "/lightning/flashes",
            params={"west": -80, "south": 35, "east": -70, "north": 42, "minutes": 60},
        )
    body = response.json()
    assert body["data"]["count"] == 1
    assert body["meta"]["stale"] is False


def test_lightning_disabled_returns_503() -> None:
    override(glm_worker=None)
    with TestClient(app) as client:
        response = client.get("/lightning/summary", params={"lat": 38.98, "lon": -76.94})
    assert response.status_code == 503
