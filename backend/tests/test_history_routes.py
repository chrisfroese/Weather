"""Tests for the historical data routes."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


class FakeSettings:
    def __init__(self, token: str = "") -> None:
        self.ncei_cdo_token = token


class FakeNCEI:
    def __init__(self, broken: bool = False) -> None:
        self.broken = broken

    async def stations(self, **kwargs: Any) -> FetchResult:
        if self.broken:
            raise UpstreamError("ncei", "down")
        return ok({"results": [{"id": "GHCND:USW00093721", "name": "COLLEGE PARK AP"}]})

    async def data(self, dataset_id: str, start: str, end: str, **kwargs: Any) -> FetchResult:
        return ok({"results": [{"datatype": "TMAX", "value": 31.2, "date": f"{start}T00:00:00"}]})

    async def normals(self, station_id: str, start: str, end: str) -> FetchResult:
        return ok({"results": [{"datatype": "DLY-TMAX-NORMAL", "value": 30.1}]})


class FakeArchive:
    async def daily(self, lat: float, lon: float, start: str, end: str) -> FetchResult:
        return ok({"daily": {"time": [start], "temperature_2m_max": [30.5]}})


class FakeUSGS:
    async def daily_values(self, sites: list[str], start: str, end: str) -> FetchResult:
        return ok({"value": {"timeSeries": []}})


class FakeCOOPS:
    async def water_level_range(self, station: str, begin: str, end: str) -> FetchResult:
        assert len(begin) == 8 and "-" not in begin
        return ok({"data": [{"t": "2026-06-01 00:00", "v": "2.1"}]})


def override(**kwargs: Any) -> None:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(**kwargs)


def teardown_function() -> None:
    app.dependency_overrides.clear()


RANGE = {"lat": 38.98, "lon": -76.94, "start": "2026-06-01", "end": "2026-06-30"}


def test_weather_uses_ncei_with_token() -> None:
    override(settings=FakeSettings(token="tok"), ncei=FakeNCEI(), open_meteo_archive=FakeArchive())
    with TestClient(app) as client:
        response = client.get("/history/weather", params=RANGE)
    body = response.json()
    assert body["meta"]["source"] == "ncei"
    assert body["meta"]["station"] == "COLLEGE PARK AP"


def test_weather_falls_back_without_token() -> None:
    override(settings=FakeSettings(), ncei=FakeNCEI(), open_meteo_archive=FakeArchive())
    with TestClient(app) as client:
        response = client.get("/history/weather", params=RANGE)
    body = response.json()
    assert body["meta"]["source"] == "open-meteo"
    assert body["data"]["daily"]["temperature_2m_max"] == [30.5]


def test_weather_falls_back_when_ncei_down() -> None:
    override(
        settings=FakeSettings(token="tok"),
        ncei=FakeNCEI(broken=True),
        open_meteo_archive=FakeArchive(),
    )
    with TestClient(app) as client:
        response = client.get("/history/weather", params=RANGE)
    assert response.json()["meta"]["source"] == "open-meteo"


def test_weather_rejects_bad_dates() -> None:
    override(settings=FakeSettings(), ncei=FakeNCEI(), open_meteo_archive=FakeArchive())
    with TestClient(app) as client:
        response = client.get(
            "/history/weather",
            params={"lat": 1, "lon": 1, "start": "06/01/2026", "end": "2026-06-30"},
        )
    assert response.status_code == 422


def test_normals_via_ncei() -> None:
    override(ncei=FakeNCEI())
    with TestClient(app) as client:
        response = client.get("/history/normals", params=RANGE)
    assert response.json()["data"]["results"][0]["datatype"] == "DLY-TMAX-NORMAL"


def test_this_day_collects_prior_years() -> None:
    override(open_meteo_archive=FakeArchive())
    with TestClient(app) as client:
        response = client.get("/history/this-day", params={"lat": 38.98, "lon": -76.94, "years": 3})
    body = response.json()
    assert len(body["data"]) == 3
    years = [int(r["date"][:4]) for r in body["data"]]
    assert years == sorted(years, reverse=True)
    assert body["data"][0]["tmax_c"] == 30.5


def test_streamflow_daily_values() -> None:
    override(usgs_water=FakeUSGS())
    with TestClient(app) as client:
        response = client.get(
            "/history/streamflow",
            params={"site": "01646500", "start": "2026-06-01", "end": "2026-06-30"},
        )
    assert response.status_code == 200


def test_tides_range_converts_dates() -> None:
    override(coops=FakeCOOPS())
    with TestClient(app) as client:
        response = client.get(
            "/history/tides",
            params={"station": "8594900", "start": "2026-06-01", "end": "2026-06-30"},
        )
    assert response.json()["data"]["data"][0]["v"] == "2.1"
