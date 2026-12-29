"""EPA AirNow client — real-time and forecast air quality (AQI).

Upstream: EPA AirNow, https://docs.airnowapi.org/
Requires a free key (AIRNOW_API_KEY); hard limit 500/hr enforced locally.
AirNow values are preliminary; verified historical data comes from AQS.

Uses the web services that replaced the latLong ones retired 2026-09-30:
https://docs.airnowapi.org/docs/AirNowAPIUpdates2026June.pdf
Rows are normalized here, so callers don't depend on AirNow's field names.
"""

from __future__ import annotations

import asyncio
import math
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any, ClassVar

from app.ratelimit import RateLimitExceeded
from app.upstream.base import FetchResult, UpstreamClient, UpstreamError

SEARCH_RADIUS_MILES = 50
MILES_PER_DEGREE_LAT = 69.0
STATION_LOOKBACK = timedelta(hours=3)


class AirNowClient(UpstreamClient):
    source: ClassVar[str] = "airnow"
    base_url: ClassVar[str] = "https://www.airnowapi.org"

    def _key(self) -> str:
        if not self._settings.airnow_api_key:
            raise UpstreamError(
                self.source,
                "AIRNOW_API_KEY is not configured; request a free key at "
                "https://docs.airnowapi.org/account/request/",
            )
        return self._settings.airnow_api_key

    def _validate(self, value: Any) -> None:
        """AirNow reports errors, including "no data here", with HTTP 200."""
        if isinstance(value, dict) and "WebServiceError" in value:
            errors = value["WebServiceError"]
            message = errors[0].get("Message") if errors else None
            raise UpstreamError(self.source, message or "unknown web service error")

    async def current_observations(self, lat: float, lon: float) -> FetchResult:
        """Closest current reading per pollutant (AirNow searches within 50 miles)."""
        params: dict[str, Any] = {
            "format": "application/json",
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "API_KEY": self._key(),
        }
        result, locations = await asyncio.gather(
            self.get_json("/aq/observation/current/ziplatlong/", params, ttl_category="current"),
            self._station_locations(lat, lon),
        )
        rows = []
        for row in result.data:
            site_lat, site_lon = locations.get(row.get("siteID"), (None, None))
            rows.append(
                {
                    "ParameterName": row.get("parameterName"),
                    "AQI": _aqi(row.get("nowcastAQI")),
                    "Category": {"Name": row.get("aqiCategoryName")},
                    "ReportingArea": row.get("reportingAreaName"),
                    "SiteName": row.get("siteName"),
                    "Latitude": site_lat,
                    "Longitude": site_lon,
                }
            )
        return replace(result, data=rows)

    async def _station_locations(
        self, lat: float, lon: float
    ) -> dict[str | None, tuple[float, float]]:
        """AQS site code -> (lat, lon) for stations near a point.

        Observations carry only a site code, so the map needs this lookup.
        It is best effort: readings are still useful without coordinates.
        """
        lat_span = SEARCH_RADIUS_MILES / MILES_PER_DEGREE_LAT
        lon_span = lat_span / max(math.cos(math.radians(lat)), 0.01)
        west, east = max(lon - lon_span, -180), min(lon + lon_span, 180)
        south, north = max(lat - lat_span, -90), min(lat + lat_span, 90)
        # Without dates only the latest hour is returned, which omits stations
        # that have not reported it yet.
        now = datetime.now(UTC)
        params: dict[str, Any] = {
            "format": "application/json",
            "BBOX": f"{west:.2f},{south:.2f},{east:.2f},{north:.2f}",
            "startDate": f"{now - STATION_LOOKBACK:%Y-%m-%dT%H}",
            "endDate": f"{now:%Y-%m-%dT%H}",
            "parameters": "OZONE,PM25,PM10,CO,NO2,SO2",
            "dataType": "A",
            "verbose": 1,
            "API_KEY": self._key(),
        }
        try:
            result = await self.get_json("/aq/data/", params, ttl_category="forecast")
        except (UpstreamError, RateLimitExceeded):
            return {}
        return {row.get("FullAQSCode"): (row["Latitude"], row["Longitude"]) for row in result.data}

    async def forecast(self, lat: float, lon: float) -> FetchResult:
        """Current AQI forecasts, one row per pollutant per forecast day."""
        params: dict[str, Any] = {
            "format": "application/json",
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "API_KEY": self._key(),
        }
        result = await self.get_json("/aq/forecast/current/", params, ttl_category="forecast")
        rows = [
            {
                "DateIssue": row.get("dateIssue"),
                "DateForecast": row.get("dateValid"),
                "ReportingArea": row.get("reportingArea"),
                "StateCode": row.get("stateCode"),
                "ParameterName": row.get("parameterName"),
                "AQI": _aqi(row.get("aqi")),
                "Category": {
                    "Number": row.get("categoryNumber"),
                    "Name": row.get("categoryName"),
                },
                "ActionDay": row.get("actionDay"),
                "Discussion": row.get("discussion"),
            }
            for row in result.data
        ]
        return replace(result, data=rows)


def _aqi(value: int | None) -> int | None:
    """AirNow sends -1 when there is no AQI value."""
    return value if value is not None and value >= 0 else None
