"""AirNow client tests against the web services introduced June 2026.

Payloads are trimmed copies of real responses.
"""

from datetime import datetime, timedelta
from typing import Any

import httpx
import pytest

from app.cache import MemoryCache
from app.config import Settings
from app.ratelimit import RateLimiter
from app.upstream.airnow import AirNowClient
from app.upstream.base import UpstreamError

OBSERVATION = {
    "dateObserved": "2026-12-24",
    "hourObserved": "12:00",
    "localTimeZone": "CST",
    "reportingAreaName": "San Antonio",
    "siteID": "482091675",
    "siteName": "San Marcos Staples Rd C1675",
    "parameterName": "OZONE",
    "nowcastAQI": 27,
    "aqiCategoryName": "Good",
}
SITE = {
    "Latitude": 29.862294,
    "Longitude": -97.928894,
    "Parameter": "OZONE",
    "AQI": 27,
    "FullAQSCode": "482091675",
}
FORECAST = {
    "dateIssue": "2026-12-23",
    "dateValid": "2026-12-24",
    "reportingArea": "San Antonio",
    "stateCode": "TX",
    "parameterName": "OZONE",
    "aqi": -1,
    "categoryNumber": 1,
    "categoryName": "Good",
    "actionDay": False,
    "discussion": "",
}
OBSERVATION_PATH = "/aq/observation/current/ziplatlong/"
SITES_PATH = "/aq/data/"
FORECAST_PATH = "/aq/forecast/current/"


def make_client(responses: dict[str, Any]) -> AirNowClient:
    """Serve each path's payload; an int is an error status."""

    def handler(request: httpx.Request) -> httpx.Response:
        payload = responses[request.url.path]
        if isinstance(payload, int):
            return httpx.Response(payload)
        return httpx.Response(200, json=payload)

    return AirNowClient(
        httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        MemoryCache(),
        RateLimiter(rules={}),
        Settings(airnow_api_key="k"),
    )


@pytest.mark.anyio
async def test_observations_are_normalized_with_station_coordinates() -> None:
    client = make_client({OBSERVATION_PATH: [OBSERVATION], SITES_PATH: [SITE]})
    result = await client.current_observations(29.703, -98.1245)
    assert result.data == [
        {
            "ParameterName": "OZONE",
            "AQI": 27,
            "Category": {"Name": "Good"},
            "ReportingArea": "San Antonio",
            "SiteName": "San Marcos Staples Rd C1675",
            "Latitude": 29.862294,
            "Longitude": -97.928894,
        }
    ]


@pytest.mark.anyio
@pytest.mark.parametrize("sites", [500, []])
async def test_observations_survive_missing_station_locations(sites: Any) -> None:
    client = make_client({OBSERVATION_PATH: [OBSERVATION], SITES_PATH: sites})
    result = await client.current_observations(29.703, -98.1245)
    assert result.data[0]["AQI"] == 27
    assert result.data[0]["Latitude"] is None


@pytest.mark.anyio
async def test_error_body_with_http_200_raises() -> None:
    """The air route relies on this to fall back to Open-Meteo."""
    error = {"WebServiceError": [{"Message": "There are no observations available"}]}
    client = make_client({OBSERVATION_PATH: error, SITES_PATH: []})
    with pytest.raises(UpstreamError, match="no observations available"):
        await client.current_observations(30, -140)


@pytest.mark.anyio
async def test_negative_aqi_means_no_value() -> None:
    client = make_client(
        {
            OBSERVATION_PATH: [{**OBSERVATION, "nowcastAQI": -1}],
            SITES_PATH: [SITE],
            FORECAST_PATH: [FORECAST],
        }
    )
    observations = await client.current_observations(29.703, -98.1245)
    forecast = await client.forecast(29.703, -98.1245)
    assert observations.data[0]["AQI"] is None
    assert forecast.data == [
        {
            "DateIssue": "2026-12-23",
            "DateForecast": "2026-12-24",
            "ReportingArea": "San Antonio",
            "StateCode": "TX",
            "ParameterName": "OZONE",
            "AQI": None,
            "Category": {"Number": 1, "Name": "Good"},
            "ActionDay": False,
            "Discussion": "",
        }
    ]


@pytest.mark.anyio
async def test_station_lookup_spans_recent_hours() -> None:
    """Stations that haven't reported this hour yet must still be located."""
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == SITES_PATH:
            seen.update(request.url.params)
            return httpx.Response(200, json=[SITE])
        return httpx.Response(200, json=[OBSERVATION])

    client = AirNowClient(
        httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        MemoryCache(),
        RateLimiter(rules={}),
        Settings(airnow_api_key="k"),
    )
    await client.current_observations(40.71, -74.0)
    start = datetime.strptime(seen["startDate"], "%Y-%m-%dT%H")
    end = datetime.strptime(seen["endDate"], "%Y-%m-%dT%H")
    assert end - start == timedelta(hours=3)
