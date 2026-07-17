"""EPA AirNow client — real-time and forecast air quality (AQI).

Upstream: EPA AirNow, https://docs.airnowapi.org/
Requires a free key (AIRNOW_API_KEY); hard limit 500/hr enforced locally.
AirNow values are preliminary; verified historical data comes from AQS.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError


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

    async def current_observations(
        self, lat: float, lon: float, distance_miles: int = 25
    ) -> FetchResult:
        params: dict[str, Any] = {
            "format": "application/json",
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "distance": distance_miles,
            "API_KEY": self._key(),
        }
        return await self.get_json(
            "/aq/observation/latLong/current/", params, ttl_category="current"
        )

    async def forecast(self, lat: float, lon: float, date: str | None = None) -> FetchResult:
        """AQI forecast; date is YYYY-MM-DD (defaults to today upstream)."""
        params: dict[str, Any] = {
            "format": "application/json",
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "API_KEY": self._key(),
        }
        if date:
            params["date"] = date
        return await self.get_json("/aq/forecast/latLong/", params, ttl_category="forecast")
