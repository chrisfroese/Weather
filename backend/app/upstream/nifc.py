"""NIFC wildland fire incidents client.

Upstream: National Interagency Fire Center WFIGS current incident
locations, served as a public ArcGIS FeatureServer (no key).
Docs/portal: https://data-nifc.opendata.arcgis.com/
Layer: WFIGS_Incident_Locations_Current (points, includes InciWeb-linked
incident metadata).
"""

from __future__ import annotations

import json
from typing import Any, ClassVar

from app.upstream.base import FetchResult, UpstreamClient, UpstreamError

_OUT_FIELDS = ",".join(
    [
        "IncidentName",
        "IncidentTypeCategory",
        "PercentContained",
        "DiscoveryAcres",
        "FireDiscoveryDateTime",
        "POOState",
        "IncidentManagementOrganization",
    ]
)


class NIFCClient(UpstreamClient):
    source: ClassVar[str] = "nifc"
    base_url: ClassVar[str] = "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services"

    def _validate(self, value: object) -> None:
        # ArcGIS reports failures as HTTP 200 with an "error" object
        if isinstance(value, dict) and "error" in value:
            raise UpstreamError(self.source, str(value["error"].get("message", "ArcGIS error")))

    async def current_incidents(
        self, west: float, south: float, east: float, north: float
    ) -> FetchResult:
        params: dict[str, Any] = {
            "f": "json",
            "where": "1=1",
            "geometry": json.dumps({"xmin": west, "ymin": south, "xmax": east, "ymax": north}),
            "geometryType": "esriGeometryEnvelope",
            "inSR": 4326,
            "outSR": 4326,
            "spatialRel": "esriSpatialRelIntersects",
            "outFields": _OUT_FIELDS,
            "returnGeometry": "true",
            "resultRecordCount": 200,
        }
        return await self.get_json(
            "/WFIGS_Incident_Locations_Current/FeatureServer/0/query",
            params,
            ttl_category="forecast",  # incident metadata updates ~daily
        )
