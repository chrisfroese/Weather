"""NOAA National Water Prediction Service client — river forecasts and flood status.

Upstream: NOAA NWPS, https://water.noaa.gov/about/api
Free, no key. Complements USGS NWIS observations with official river-stage
forecasts and flood categories.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class NWPSClient(UpstreamClient):
    source: ClassVar[str] = "nwps"
    base_url: ClassVar[str] = "https://api.water.noaa.gov/nwps/v1"

    async def gauges_by_bbox(
        self, west: float, south: float, east: float, north: float
    ) -> FetchResult:
        # srid is required for lat/lon boxes; default srid returns ~nothing.
        # https://api.water.noaa.gov/nwps/v1/docs/
        params: dict[str, Any] = {
            "srid": "EPSG_4326",
            "bbox.xmin": round(west, 4),
            "bbox.ymin": round(south, 4),
            "bbox.xmax": round(east, 4),
            "bbox.ymax": round(north, 4),
        }
        return await self.get_json("/gauges", params, ttl_category="current")

    async def gauge(self, gauge_id: str) -> FetchResult:
        """Detail incl. flood categories for one gauge (NWS LID, e.g. 'ANAW2')."""
        return await self.get_json(f"/gauges/{gauge_id}", ttl_category="current")

    async def gauge_stageflow(self, gauge_id: str) -> FetchResult:
        """Observed + forecast stage/flow series for one gauge."""
        return await self.get_json(f"/gauges/{gauge_id}/stageflow", ttl_category="current")
