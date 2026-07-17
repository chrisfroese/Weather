"""EPA Air Quality System (AQS) client — verified historical air quality.

Upstream: EPA AQS, https://aqs.epa.gov/aqsweb/documents/data_api.html
The quality-assured archive AirNow data matures into; used for the
historical comparison view. Requires registered email + key (AQS_EMAIL,
AQS_KEY — separate registration from AirNow).
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError


class AQSClient(UpstreamClient):
    source: ClassVar[str] = "aqs"
    base_url: ClassVar[str] = "https://aqs.epa.gov/data/api"

    def _credentials(self) -> dict[str, str]:
        if not (self._settings.aqs_email and self._settings.aqs_key):
            raise UpstreamError(
                self.source,
                "AQS_EMAIL/AQS_KEY are not configured; sign up via "
                "https://aqs.epa.gov/data/api/signup?email=you@example.com",
            )
        return {"email": self._settings.aqs_email, "key": self._settings.aqs_key}

    async def daily_data_by_box(
        self,
        param_codes: list[str],
        begin_date: str,
        end_date: str,
        min_lat: float,
        max_lat: float,
        min_lon: float,
        max_lon: float,
    ) -> FetchResult:
        """Daily summaries in a bounding box. Dates are YYYYMMDD; param codes
        are AQS codes, e.g. 88101 = PM2.5, 44201 = ozone."""
        params: dict[str, Any] = {
            **self._credentials(),
            "param": ",".join(param_codes),
            "bdate": begin_date,
            "edate": end_date,
            "minlat": round(min_lat, 4),
            "maxlat": round(max_lat, 4),
            "minlon": round(min_lon, 4),
            "maxlon": round(max_lon, 4),
        }
        return await self.get_json("/dailyData/byBox", params, ttl_category="historical")
