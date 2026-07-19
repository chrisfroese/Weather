"""Open-Meteo historical weather (ERA5 reanalysis) client.

Upstream: Open-Meteo archive API, https://open-meteo.com/en/docs/historical-weather-api
Keyless fallback for historical daily weather when no NCEI CDO token is
configured; ERA5-derived, verifiable against NCEI station records. Shares
the "open-meteo" source identity and its 10k/day hard limit.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient

DAILY_FIELDS = ["temperature_2m_max", "temperature_2m_min", "precipitation_sum"]


class OpenMeteoArchiveClient(UpstreamClient):
    source: ClassVar[str] = "open-meteo"
    base_url: ClassVar[str] = "https://archive-api.open-meteo.com"

    async def daily(self, lat: float, lon: float, start_date: str, end_date: str) -> FetchResult:
        """Daily history; dates are YYYY-MM-DD."""
        params: dict[str, Any] = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "start_date": start_date,
            "end_date": end_date,
            "daily": ",".join(DAILY_FIELDS),
            "timezone": "auto",
        }
        return await self.get_json("/v1/archive", params, ttl_category="historical")
