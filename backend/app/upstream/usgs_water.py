"""USGS Water Services (NWIS) client — streamflow and gage data.

Upstream: USGS, https://waterservices.usgs.gov/
Free; no key required. Instantaneous values (~15 min) for current
conditions, daily values for historical charts. Common parameter codes:
00060 = discharge (cfs), 00065 = gage height (ft).
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class USGSWaterClient(UpstreamClient):
    source: ClassVar[str] = "usgs-water"
    base_url: ClassVar[str] = "https://waterservices.usgs.gov/nwis"

    async def instantaneous_by_bbox(
        self,
        west: float,
        south: float,
        east: float,
        north: float,
        parameter_codes: list[str] | None = None,
    ) -> FetchResult:
        """Latest instantaneous values for all active sites in a bounding box."""
        params: dict[str, Any] = {
            "format": "json",
            "bBox": f"{west:.4f},{south:.4f},{east:.4f},{north:.4f}",
            "parameterCd": ",".join(parameter_codes or ["00060", "00065"]),
            "siteStatus": "active",
        }
        return await self.get_json("/iv/", params, ttl_category="current")

    async def instantaneous_by_site(self, site_ids: list[str], period: str = "P7D") -> FetchResult:
        """Recent instantaneous series for specific sites; period is ISO-8601 (e.g. P7D)."""
        params: dict[str, Any] = {
            "format": "json",
            "sites": ",".join(site_ids),
            "parameterCd": "00060,00065",
            "period": period,
        }
        return await self.get_json("/iv/", params, ttl_category="current")

    async def daily_values(
        self, site_ids: list[str], start_date: str, end_date: str
    ) -> FetchResult:
        """Historical daily mean discharge; dates are YYYY-MM-DD."""
        params: dict[str, Any] = {
            "format": "json",
            "sites": ",".join(site_ids),
            "parameterCd": "00060",
            "startDT": start_date,
            "endDT": end_date,
        }
        return await self.get_json("/dv/", params, ttl_category="historical")
