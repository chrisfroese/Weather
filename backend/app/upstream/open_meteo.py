"""Open-Meteo client — forecast fallback and international coverage.

Upstream: Open-Meteo (re-serves DWD/NOAA/ECMWF/etc. national models),
https://open-meteo.com/en/docs
No key for non-commercial use; hard limit 10k requests/day enforced locally.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class OpenMeteoClient(UpstreamClient):
    source: ClassVar[str] = "open-meteo"
    base_url: ClassVar[str] = "https://api.open-meteo.com"

    async def forecast(
        self,
        lat: float,
        lon: float,
        *,
        current: list[str] | None = None,
        hourly: list[str] | None = None,
        daily: list[str] | None = None,
        timezone: str = "auto",
        forecast_days: int = 7,
    ) -> FetchResult:
        params: dict[str, Any] = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "timezone": timezone,
            "forecast_days": forecast_days,
        }
        if current:
            params["current"] = ",".join(current)
        if hourly:
            params["hourly"] = ",".join(hourly)
        if daily:
            params["daily"] = ",".join(daily)
        return await self.get_json("/v1/forecast", params, ttl_category="forecast")
