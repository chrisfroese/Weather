"""Active watches/warnings/advisories routes.

Upstream data source: NWS Alerts /alerts/active,
https://www.weather.gov/documentation/services-web-alerts
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.deps import AppState, get_state
from app.routers.util import envelope

router = APIRouter(prefix="/alerts", tags=["alerts"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]


@router.get("/active")
async def active(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """Alerts covering a specific point (dashboard widget)."""
    result = await state.nws.alerts_active(point=(lat, lon))
    return envelope(result, "nws")


@router.get("/region")
async def region(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    """All active alerts for the state containing the point (map layer, GeoJSON)."""
    points = await state.nws.points(lat, lon)
    try:
        area: str = points.data["properties"]["relativeLocation"]["properties"]["state"]
    except KeyError as exc:
        raise HTTPException(
            status_code=404, detail="Point is not inside a U.S. state; alerts unavailable"
        ) from exc
    result = await state.nws.alerts_active(area=area)
    return envelope(result, "nws", area=area)
