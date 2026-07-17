"""NOAA Space Weather Prediction Center client — geomagnetic and solar activity.

Upstream: NOAA SWPC, https://www.swpc.noaa.gov/content/data-access
Static/rolling JSON files from services.swpc.noaa.gov rather than a
queryable REST API; free, no key.
"""

from __future__ import annotations

from typing import ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class SWPCClient(UpstreamClient):
    source: ClassVar[str] = "swpc"
    base_url: ClassVar[str] = "https://services.swpc.noaa.gov"

    async def planetary_k_index(self) -> FetchResult:
        """Recent Kp index values (geomagnetic activity)."""
        return await self.get_json("/products/noaa-planetary-k-index.json", ttl_category="current")

    async def alerts(self) -> FetchResult:
        """Active space-weather alerts, watches, and warnings."""
        return await self.get_json("/products/alerts.json", ttl_category="current")

    async def aurora_forecast(self) -> FetchResult:
        """OVATION aurora probability grid (30-min forecast)."""
        return await self.get_json("/json/ovation_aurora_latest.json", ttl_category="current")
