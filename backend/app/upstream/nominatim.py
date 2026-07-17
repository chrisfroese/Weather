"""Nominatim client — geocoding and reverse geocoding.

Upstream: OpenStreetMap Nominatim, https://nominatim.org/release-docs/latest/api/
Free; usage policy requires an identifying User-Agent, max 1 request/s
(enforced locally), and visible "© OpenStreetMap contributors" attribution
(rendered by the frontend).
"""

from __future__ import annotations

from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient


class NominatimClient(UpstreamClient):
    source: ClassVar[str] = "nominatim"
    base_url: ClassVar[str] = "https://nominatim.openstreetmap.org"

    def _headers(self) -> dict[str, str]:
        return {"User-Agent": self._settings.nws_user_agent}

    async def search(self, query: str, limit: int = 5) -> FetchResult:
        params: dict[str, Any] = {
            "q": query,
            "format": "jsonv2",
            "limit": limit,
            "addressdetails": 1,
        }
        return await self.get_json("/search", params, ttl_category="static")

    async def reverse(self, lat: float, lon: float) -> FetchResult:
        params: dict[str, Any] = {
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "format": "jsonv2",
        }
        return await self.get_json("/reverse", params, ttl_category="static")
