"""NOAA NCEI Climate Data Online (CDO) v2 client — historical weather/climate.

Upstream: NOAA National Centers for Environmental Information,
https://www.ncdc.noaa.gov/cdo-web/webservices/v2
Requires a free token (NCEI_CDO_TOKEN); hard limits 5/s and 10k/day
enforced locally.
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError


class NCEIClient(UpstreamClient):
    source: ClassVar[str] = "ncei"
    base_url: ClassVar[str] = "https://www.ncei.noaa.gov/cdo-web/api/v2"

    def _headers(self) -> dict[str, str]:
        if not self._settings.ncei_cdo_token:
            raise UpstreamError(
                self.source,
                "NCEI_CDO_TOKEN is not configured; request a free token at "
                "https://www.ncei.noaa.gov/cdo-web/token",
            )
        return {"token": self._settings.ncei_cdo_token}

    async def data(
        self,
        dataset_id: str,
        start_date: str,
        end_date: str,
        *,
        station_id: str | None = None,
        datatype_ids: list[str] | None = None,
        units: str = "metric",
        limit: int = 1000,
    ) -> FetchResult:
        """Observations from a dataset, e.g. GHCND daily summaries. Dates are YYYY-MM-DD."""
        params: dict[str, Any] = {
            "datasetid": dataset_id,
            "startdate": start_date,
            "enddate": end_date,
            "units": units,
            "limit": limit,
        }
        if station_id:
            params["stationid"] = station_id
        if datatype_ids:
            params["datatypeid"] = datatype_ids
        return await self.get_json("/data", params, ttl_category="historical")

    async def stations(
        self,
        *,
        extent: tuple[float, float, float, float] | None = None,
        dataset_id: str = "GHCND",
        limit: int = 100,
    ) -> FetchResult:
        """Station metadata; extent is (min_lat, min_lon, max_lat, max_lon)."""
        params: dict[str, Any] = {"datasetid": dataset_id, "limit": limit}
        if extent is not None:
            params["extent"] = ",".join(f"{v:.4f}" for v in extent)
        return await self.get_json("/stations", params, ttl_category="static")

    async def normals(self, station_id: str, start_date: str, end_date: str) -> FetchResult:
        """Long-term climate normals (NORMAL_DLY dataset) for comparison charts."""
        return await self.data(
            "NORMAL_DLY", start_date, end_date, station_id=station_id, units="metric"
        )
