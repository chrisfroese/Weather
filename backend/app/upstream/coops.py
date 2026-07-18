"""NOAA CO-OPS Tides & Currents client — tide observations and predictions.

Upstream: NOAA Center for Operational Oceanographic Products and Services,
https://api.tidesandcurrents.noaa.gov/api/prod/
Free, no key. Station metadata via the separate MDAPI.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError


class COOPSClient(UpstreamClient):
    source: ClassVar[str] = "coops"
    base_url: ClassVar[str] = "https://api.tidesandcurrents.noaa.gov"

    def _validate(self, value: object) -> None:
        # CO-OPS returns HTTP 200 with {"error": {"message": ...}} on failure
        if isinstance(value, dict) and "error" in value:
            message = value["error"].get("message", "unknown CO-OPS error")
            raise UpstreamError(self.source, message)

    _COMMON: ClassVar[dict[str, str]] = {
        "time_zone": "lst_ldt",
        "units": "english",
        "format": "json",
        "application": "weather-dashboard",
    }

    async def water_level_latest(self, station: str) -> FetchResult:
        params: dict[str, Any] = {
            **self._COMMON,
            "station": station,
            "product": "water_level",
            "datum": "MLLW",
            "date": "latest",
        }
        return await self.get_json("/api/prod/datagetter", params, ttl_category="current")

    async def predictions(
        self, station: str, begin_date: str, end_date: str, interval: str = "hilo"
    ) -> FetchResult:
        """Tide predictions; dates are YYYYMMDD; interval 'hilo' or 'h' (hourly)."""
        params: dict[str, Any] = {
            **self._COMMON,
            "station": station,
            "product": "predictions",
            "datum": "MLLW",
            "begin_date": begin_date,
            "end_date": end_date,
            "interval": interval,
        }
        return await self.get_json("/api/prod/datagetter", params, ttl_category="forecast")

    async def water_level_range(self, station: str, begin_date: str, end_date: str) -> FetchResult:
        """Verified historical water levels; dates are YYYYMMDD."""
        params: dict[str, Any] = {
            **self._COMMON,
            "station": station,
            "product": "water_level",
            "datum": "MLLW",
            "begin_date": begin_date,
            "end_date": end_date,
        }
        return await self.get_json("/api/prod/datagetter", params, ttl_category="historical")

    async def stations(self, station_type: str = "waterlevels") -> FetchResult:
        """Station list from the CO-OPS metadata API (MDAPI)."""
        return await self.get_json(
            f"/mdapi/prod/webapi/stations.json?type={station_type}",
            ttl_category="static",
        )
