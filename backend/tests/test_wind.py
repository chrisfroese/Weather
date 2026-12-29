"""Tests for the wind route and its two source formats (no network)."""

import time
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import wind
from app.deps import get_state
from app.main import app
from app.upstream.base import FetchResult, UpstreamError

NOW = datetime(2026, 12, 27, 14, 40, tzinfo=UTC)


def layer(*values: tuple[str, float | None]) -> dict[str, Any]:
    return {"values": [{"validTime": t, "value": v} for t, v in values]}


def test_nws_intervals_expand_to_hours_from_the_current_one() -> None:
    grid = {
        "properties": {
            "windSpeed": layer(
                ("2026-12-27T13:00:00+00:00/PT2H", 10.0), ("2026-12-27T15:00:00+00:00/P1DT2H", 20.0)
            ),
            "windGust": layer(("2026-12-27T15:00:00+00:00/PT1H", 35.0)),
            "windDirection": layer(("2026-12-27T12:00:00+00:00/PT12H", 270)),
        }
    }
    hours = wind.from_nws_grid(grid, NOW)
    assert len(hours) == 24
    assert hours[0] == {
        "time": "2026-12-27T14:00:00+00:00",
        "speed_kmh": 10.0,
        "gust_kmh": None,
        "direction_deg": 270,
    }
    assert [h["speed_kmh"] for h in hours[1:]] == [20.0] * 23
    assert [h["gust_kmh"] for h in hours[:3]] == [None, 35.0, None]


def test_nws_rejects_unknown_duration() -> None:
    with pytest.raises(ValueError, match="duration"):
        wind.from_nws_grid(
            {"properties": {"windSpeed": layer(("2026-12-27T13:00:00+00:00/P1M", 1.0))}}, NOW
        )


def open_meteo(start: datetime, offset_s: int) -> dict[str, Any]:
    n = 72
    return {
        "utc_offset_seconds": offset_s,
        "hourly": {
            "time": [(start + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(n)],
            "wind_speed_10m": [float(i) for i in range(n)],
            "wind_gusts_10m": [float(i * 2) for i in range(n)],
            "wind_direction_10m": [90] * n,
        },
    }


def test_open_meteo_local_times_become_utc() -> None:
    hours = wind.from_open_meteo(open_meteo(datetime(2026, 12, 27), 3600), NOW)
    assert len(hours) == 24
    # 14:00 UTC is 15:00 in Paris, the 16th row
    assert hours[0]["time"] == "2026-12-27T14:00:00+00:00"
    assert (hours[0]["speed_kmh"], hours[0]["gust_kmh"]) == (15.0, 30.0)


class FakeNWS:
    def __init__(self, grid: dict[str, Any] | None) -> None:
        self.grid = grid

    async def points(self, lat: float, lon: float) -> FetchResult:
        if self.grid is None:
            raise UpstreamError("nws", "down")
        data = {"properties": {"gridId": "LWX", "gridX": 96, "gridY": 71}}
        return FetchResult(data, time.time(), stale=False, from_cache=False)

    async def grid_data(self, office: str, gx: int, gy: int) -> FetchResult:
        return FetchResult(self.grid, time.time(), stale=False, from_cache=False)


class FakeOpenMeteo:
    async def forecast(self, lat: float, lon: float, **kwargs: Any) -> FetchResult:
        assert "wind_gusts_10m" in kwargs["hourly"]
        midnight = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        return FetchResult(open_meteo(midnight, 3600), time.time(), stale=False, from_cache=False)


def get_wind(grid: dict[str, Any] | None) -> dict[str, Any]:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(
        nws=FakeNWS(grid), open_meteo=FakeOpenMeteo()
    )
    try:
        with TestClient(app) as client:
            response = client.get("/weather/wind", params={"lat": 38.98, "lon": -76.94})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def test_route_uses_nws() -> None:
    start = (datetime.now(UTC) - timedelta(hours=2)).replace(minute=0, second=0, microsecond=0)
    body = get_wind({"properties": {"windSpeed": layer((f"{start.isoformat()}/P2D", 12.0))}})
    assert body["meta"]["source"] == "nws"
    assert body["data"]["utc_offset_min"] is None
    assert len(body["data"]["hours"]) == 24


@pytest.mark.parametrize("grid", [None, {"properties": {}}])
def test_route_falls_back_when_nws_is_down_or_has_no_wind(grid: dict[str, Any] | None) -> None:
    body = get_wind(grid)
    assert body["meta"]["source"] == "open-meteo"
    assert body["data"]["utc_offset_min"] == 60
    assert len(body["data"]["hours"]) == 24
