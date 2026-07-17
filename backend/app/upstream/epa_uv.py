"""EPA Envirofacts UV Index client — hourly and daily UV forecasts.

Upstream: EPA Envirofacts (joint EPA/NOAA UV product),
https://www.epa.gov/enviro/web-services
Free, no key. Queried by ZIP code (the API also supports CITY/STATE).
"""

from __future__ import annotations

from typing import ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class EPAUVClient(UpstreamClient):
    source: ClassVar[str] = "epa-uv"
    base_url: ClassVar[str] = "https://data.epa.gov/efservice"

    async def uv_hourly(self, zip_code: str) -> FetchResult:
        return await self.get_json(
            f"/getEnvirofactsUVHOURLY/ZIP/{zip_code}/JSON", ttl_category="forecast"
        )

    async def uv_daily(self, zip_code: str) -> FetchResult:
        return await self.get_json(
            f"/getEnvirofactsUVDAILY/ZIP/{zip_code}/JSON", ttl_category="forecast"
        )
