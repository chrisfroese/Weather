"""Tests for water/tides routes and USGS/NWPS payload transforms."""

import time
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.deps import get_state
from app.main import app
from app.routers.water import merge_nwps_status, parse_usgs_iv
from app.upstream.base import FetchResult, UpstreamError


def ok(data: Any) -> FetchResult:
    return FetchResult(data, time.time(), stale=False, from_cache=False)


USGS_IV = {
    "value": {
        "timeSeries": [
            {
                "sourceInfo": {
                    "siteName": "POTOMAC RIVER NEAR WASH, DC",
                    "siteCode": [{"value": "01646500"}],
                    "geoLocation": {"geogLocation": {"latitude": 38.95, "longitude": -77.13}},
                },
                "variable": {"variableCode": [{"value": "00060"}]},
                "values": [
                    {
                        "value": [
                            {"value": "3010", "dateTime": "2026-07-17T20:00:00.000-04:00"},
                            {"value": "2990", "dateTime": "2026-07-17T20:15:00.000-04:00"},
                        ]
                    }
                ],
            },
            {
                "sourceInfo": {
                    "siteName": "POTOMAC RIVER NEAR WASH, DC",
                    "siteCode": [{"value": "01646500"}],
                    "geoLocation": {"geogLocation": {"latitude": 38.95, "longitude": -77.13}},
                },
                "variable": {"variableCode": [{"value": "00065"}]},
                "values": [{"value": [{"value": "3.1", "dateTime": "t"}]}],
            },
        ]
    }
}

NWPS_GAUGES = {
    "gauges": [
        {
            # usgsId is null on the list endpoint; joined by proximity
            "lid": "BRKM2",
            "usgsId": None,
            "latitude": 38.9502,
            "longitude": -77.1301,
            "status": {"observed": {"floodCategory": "action"}},
        },
        {
            "lid": "FARAW",
            "usgsId": None,
            "latitude": 44.0,
            "longitude": -100.0,
            "status": {"observed": {"floodCategory": "major"}},
        },
    ]
}


def test_parse_usgs_iv_merges_params_per_site() -> None:
    sites = parse_usgs_iv(USGS_IV)
    assert len(sites) == 1
    site = sites[0]
    assert site["site_id"] == "01646500"
    assert site["values"]["00060"]["value"] == "2990"  # latest point
    assert site["values"]["00065"]["value"] == "3.1"
    assert site["lat"] == 38.95


def test_merge_nwps_status_joins_by_proximity() -> None:
    sites = parse_usgs_iv(USGS_IV)
    merge_nwps_status(sites, NWPS_GAUGES)
    assert sites[0]["lid"] == "BRKM2", "should match the ~30m-away gauge, not the far one"
    assert sites[0]["flood_category"] == "action"


def test_merge_nwps_status_prefers_usgs_id_when_present() -> None:
    sites = parse_usgs_iv(USGS_IV)
    payload = {
        "gauges": [
            {
                "lid": "EXACT",
                "usgsId": "01646500",
                "latitude": 10.0,
                "longitude": 10.0,
                "status": {"observed": {"floodCategory": "minor"}},
            }
        ]
    }
    merge_nwps_status(sites, payload)
    assert sites[0]["lid"] == "EXACT"
    assert sites[0]["flood_category"] == "minor"


class FakeUSGS:
    async def instantaneous_by_bbox(self, *args: Any, **kwargs: Any) -> FetchResult:
        return ok(USGS_IV)

    async def instantaneous_by_site(self, sites: list[str], period: str) -> FetchResult:
        return ok(USGS_IV)


class FakeNWPS:
    def __init__(self, broken: bool = False) -> None:
        self.broken = broken

    async def gauges_by_bbox(self, *args: Any) -> FetchResult:
        if self.broken:
            raise UpstreamError("nwps", "down")
        return ok(NWPS_GAUGES)


class FakeCOOPS:
    async def stations(self, station_type: str = "waterlevels") -> FetchResult:
        return ok(
            {
                "stations": [
                    {
                        "id": "8594900",
                        "name": "Washington",
                        "state": "DC",
                        "lat": 38.873,
                        "lng": -77.021,
                    },
                    {
                        "id": "9414290",
                        "name": "San Francisco",
                        "state": "CA",
                        "lat": 37.806,
                        "lng": -122.465,
                    },
                ]
            }
        )

    async def predictions(self, station: str, begin: str, end: str, interval: str) -> FetchResult:
        return ok({"predictions": [{"t": "2026-07-18 01:46", "v": "3.1", "type": "H"}]})


def override(**clients: Any) -> None:
    app.dependency_overrides[get_state] = lambda: SimpleNamespace(**clients)


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_gages_merges_flood_categories() -> None:
    override(usgs_water=FakeUSGS(), nwps=FakeNWPS())
    with TestClient(app) as client:
        response = client.get(
            "/water/gages", params={"west": -78, "south": 38, "east": -76, "north": 40}
        )
    body = response.json()
    assert body["data"][0]["flood_category"] == "action"
    assert body["data"][0]["lid"] == "BRKM2"


def test_gages_survives_nwps_outage() -> None:
    override(usgs_water=FakeUSGS(), nwps=FakeNWPS(broken=True))
    with TestClient(app) as client:
        response = client.get(
            "/water/gages", params={"west": -78, "south": 38, "east": -76, "north": 40}
        )
    body = response.json()
    assert response.status_code == 200
    assert body["data"][0]["flood_category"] is None


def test_tides_nearest_picks_closest_station() -> None:
    override(coops=FakeCOOPS())
    with TestClient(app) as client:
        response = client.get("/tides/nearest", params={"lat": 38.98, "lon": -76.94})
    body = response.json()
    assert body["data"]["id"] == "8594900"
    assert body["data"]["distance_km"] < 50


def test_tides_nearest_404_when_inland() -> None:
    override(coops=FakeCOOPS())
    with TestClient(app) as client:
        response = client.get("/tides/nearest", params={"lat": 39.7, "lon": -105.0})
    assert response.status_code == 404


def test_tides_predictions() -> None:
    override(coops=FakeCOOPS())
    with TestClient(app) as client:
        response = client.get("/tides/predictions", params={"station": "8594900", "days": 2})
    body = response.json()
    assert body["meta"]["station"] == "8594900"
    assert body["data"]["predictions"][0]["type"] == "H"
