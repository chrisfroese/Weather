"""National Weather Service API client — current conditions, forecasts, alerts.

Upstream: NWS/NOAA, https://api.weather.gov
Docs: https://www.weather.gov/documentation/services-web-api
Requires an identifying User-Agent with contact email; ~1 request/30s per
resource, enforced via per-path rate keys.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class NWSClient(UpstreamClient):
    source: ClassVar[str] = "nws"
    base_url: ClassVar[str] = "https://api.weather.gov"

    def _headers(self) -> dict[str, str]:
        return {
            "User-Agent": self._settings.nws_user_agent,
            "Accept": "application/geo+json",
        }

    async def points(self, lat: float, lon: float) -> FetchResult:
        """Gridpoint metadata for a location (forecast office, grid x/y, station URLs)."""
        path = f"/points/{lat:.4f},{lon:.4f}"
        return await self.get_json(path, ttl_category="static", rate_key=path)

    async def forecast(self, office: str, grid_x: int, grid_y: int) -> FetchResult:
        """7-day forecast (12-hour periods) for a gridpoint."""
        path = f"/gridpoints/{office}/{grid_x},{grid_y}/forecast"
        return await self.get_json(path, ttl_category="forecast", rate_key=path)

    async def forecast_hourly(self, office: str, grid_x: int, grid_y: int) -> FetchResult:
        path = f"/gridpoints/{office}/{grid_x},{grid_y}/forecast/hourly"
        return await self.get_json(path, ttl_category="forecast", rate_key=path)

    async def grid_data(self, office: str, grid_x: int, grid_y: int) -> FetchResult:
        """Raw numeric forecast layers for a gridpoint, including wind gusts."""
        path = f"/gridpoints/{office}/{grid_x},{grid_y}"
        return await self.get_json(path, ttl_category="forecast", rate_key=path)

    async def stations(self, office: str, grid_x: int, grid_y: int) -> FetchResult:
        """Observation stations serving a gridpoint, nearest first."""
        path = f"/gridpoints/{office}/{grid_x},{grid_y}/stations"
        return await self.get_json(path, ttl_category="static", rate_key=path)

    async def latest_observation(self, station_id: str) -> FetchResult:
        path = f"/stations/{station_id}/observations/latest"
        return await self.get_json(path, ttl_category="current", rate_key=path)

    async def alerts_active(
        self,
        point: tuple[float, float] | None = None,
        area: str | None = None,
        event: str | None = None,
    ) -> FetchResult:
        """Active watches/warnings/advisories (JSON-LD/GeoJSON).

        Docs: https://www.weather.gov/documentation/services-web-alerts
        """
        params: dict[str, Any] = {}
        if point is not None:
            params["point"] = f"{point[0]:.4f},{point[1]:.4f}"
        if area is not None:
            params["area"] = area
        if event is not None:
            params["event"] = event
        rate_key = "/alerts/active?" + ",".join(f"{k}={v}" for k, v in sorted(params.items()))
        return await self.get_json(
            "/alerts/active", params, ttl_category="current", rate_key=rate_key
        )
