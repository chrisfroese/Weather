"""USNO Astronomical Applications client — sun/moon rise/set, phase, twilight.

Upstream: U.S. Naval Observatory AA API v4, https://aa.usno.navy.mil/data/api
Free, no key. USNO has had extended outages historically, so results are
cached aggressively (static TTL — the values are deterministic) and the
frontend has a client-side NOAA GML solar-calculator fallback.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class USNOClient(UpstreamClient):
    source: ClassVar[str] = "usno"
    base_url: ClassVar[str] = "https://aa.usno.navy.mil/api"

    async def one_day(self, date: str, lat: float, lon: float, tz_offset: float) -> FetchResult:
        """Rise/set/transit for sun and moon plus phase for one day.

        date is YYYY-MM-DD; tz_offset is hours from UTC (e.g. -5).
        """
        params: dict[str, Any] = {
            "date": date,
            "coords": f"{lat:.4f},{lon:.4f}",
            "tz": tz_offset,
        }
        return await self.get_json("/rstt/oneday", params, ttl_category="static")

    async def moon_phases(self, date: str, num_phases: int = 8) -> FetchResult:
        """Upcoming primary moon phases starting from date (YYYY-MM-DD)."""
        params: dict[str, Any] = {"date": date, "nump": num_phases}
        return await self.get_json("/moon/phases/date", params, ttl_category="static")
