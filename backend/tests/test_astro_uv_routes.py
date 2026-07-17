"""Tests for astro and UV routes with stubbed upstream clients."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


class FakeUSNO:
    async def one_day(self, date: str, lat: float, lon: float, tz: float) -> FetchResult:
        return ok({"properties": {"data": {"curphase": "Waxing Crescent", "date": date}}})


class FakeNominatim:
    def __init__(self, postcode: str | None, country: str = "us") -> None:
        self.postcode = postcode
        self.country = country

    async def reverse(self, lat: float, lon: float) -> FetchResult:
        address: dict[str, str] = {"country_code": self.country}
        if self.postcode:
            address["postcode"] = self.postcode
        return ok({"address": address})


class FakeEPAUV:
    def __init__(self, broken: bool = False) -> None:
        self.broken = broken

    async def uv_daily(self, zip_code: str) -> FetchResult:
        if self.broken:
            raise UpstreamError("epa-uv", "down")
        return ok([{"ZIP": zip_code, "UV_INDEX": 7}])

    async def uv_hourly(self, zip_code: str) -> FetchResult:
        return ok([{"ZIP": zip_code, "UV_VALUE": 5}])


class FakeOpenMeteo:
    async def forecast(self, lat: float, lon: float, **kwargs: Any) -> FetchResult:
        return ok({"daily": {"uv_index_max": [6.5]}})


def override(**clients: Any) -> None:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(**clients)


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_astro_oneday() -> None:
    override(usno=FakeUSNO())
    with TestClient(app) as client:
        response = client.get(
            "/astro/oneday", params={"lat": 38.98, "lon": -76.94, "date": "2026-07-17", "tz": -4}
        )
    body = response.json()
    assert response.status_code == 200
    assert body["meta"]["source"] == "usno"
    assert body["data"]["properties"]["data"]["curphase"] == "Waxing Crescent"


def test_astro_rejects_bad_date() -> None:
    override(usno=FakeUSNO())
    with TestClient(app) as client:
        response = client.get(
            "/astro/oneday", params={"lat": 38.98, "lon": -76.94, "date": "07/17/2026"}
        )
    assert response.status_code == 422


def test_uv_daily_uses_epa_for_us_zip() -> None:
    override(nominatim=FakeNominatim("20740"), epa_uv=FakeEPAUV(), open_meteo=FakeOpenMeteo())
    with TestClient(app) as client:
        response = client.get("/uv/daily", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert body["meta"]["source"] == "epa-uv"
    assert body["meta"]["zip"] == "20740"


def test_uv_daily_falls_back_without_us_zip() -> None:
    override(
        nominatim=FakeNominatim(None, country="fr"), epa_uv=FakeEPAUV(), open_meteo=FakeOpenMeteo()
    )
    with TestClient(app) as client:
        response = client.get("/uv/daily", params={"lat": 48.85, "lon": 2.35})
    body = response.json()
    assert body["meta"]["source"] == "open-meteo"
    assert body["data"]["daily"]["uv_index_max"] == [6.5]


def test_uv_daily_falls_back_when_epa_down() -> None:
    override(
        nominatim=FakeNominatim("20740"), epa_uv=FakeEPAUV(broken=True), open_meteo=FakeOpenMeteo()
    )
    with TestClient(app) as client:
        response = client.get("/uv/daily", params={"lat": 38.98, "lon": -76.94})
    assert response.json()["meta"]["source"] == "open-meteo"
