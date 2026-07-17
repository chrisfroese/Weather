"""NASA FIRMS client — satellite-detected active fire hotspots.

Upstream: NASA Fire Information for Resource Management System,
https://firms.modaps.eosdis.nasa.gov/api/area/
Requires a free MAP_KEY (FIRMS_MAP_KEY). Returns CSV of VIIRS/MODIS
hotspot detections; parsed to dicts here.
"""

from __future__ import annotations

import csv
import io
from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError


class FIRMSClient(UpstreamClient):
    source: ClassVar[str] = "firms"
    base_url: ClassVar[str] = "https://firms.modaps.eosdis.nasa.gov"

    def _key(self) -> str:
        if not self._settings.firms_map_key:
            raise UpstreamError(
                self.source,
                "FIRMS_MAP_KEY is not configured; request a free key at "
                "https://firms.modaps.eosdis.nasa.gov/api/map_key/",
            )
        return self._settings.firms_map_key

    async def hotspots(
        self,
        west: float,
        south: float,
        east: float,
        north: float,
        *,
        sensor: str = "VIIRS_SNPP_NRT",
        day_range: int = 1,
    ) -> FetchResult:
        """Hotspot detections in a bounding box over the past `day_range` days."""
        bbox = f"{west:.2f},{south:.2f},{east:.2f},{north:.2f}"
        path = f"/api/area/csv/{self._key()}/{sensor}/{bbox}/{day_range}"
        result = await self.get_text(path, ttl_category="current")
        rows: list[dict[str, Any]] = list(csv.DictReader(io.StringIO(str(result.data))))
        return FetchResult(rows, result.cached_at, result.stale, result.from_cache)
