"""Open-Meteo Air Quality client — AQI fallback when AirNow is unavailable.

Upstream: Open-Meteo air-quality API (CAMS-derived),
https://open-meteo.com/en/docs/air-quality-api
Separate hostname from the forecast API; shares the "open-meteo" source
identity so the 10k/day hard limit covers both.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient

CURRENT_FIELDS = [
    "us_aqi",
    "pm2_5",
    "pm10",
    "ozone",
    "nitrogen_dioxide",
    "sulphur_dioxide",
    "carbon_monoxide",
]


class OpenMeteoAirClient(UpstreamClient):
    source: ClassVar[str] = "open-meteo"
    base_url: ClassVar[str] = "https://air-quality-api.open-meteo.com"

    async def current(self, lat: float, lon: float) -> FetchResult:
        params: dict[str, Any] = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "current": ",".join(CURRENT_FIELDS),
            "timezone": "auto",
        }
        return await self.get_json("/v1/air-quality", params, ttl_category="current")
