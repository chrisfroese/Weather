"""Astronomy routes: sun/moon rise/set, phase.

Upstream data source: USNO Astronomical Applications API v4 (primary).
USNO has a history of extended outages, so results cache with the static
TTL; the frontend additionally has a client-side NOAA-GML-style solar
fallback for sunrise/sunset.
"""

from __future__ import annotations

from datetime import date as date_type
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope

router = APIRouter(prefix="/astro", tags=["astro"])


@router.get("/oneday")
async def oneday(
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    state: Annotated[AppState, Depends(get_state)],
    date: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}-\d{2}$")] = None,
    tz: Annotated[float, Query(ge=-14, le=14)] = 0,
) -> dict[str, Any]:
    """Sun/moon rise, set, transit, twilight, and moon phase for one day.

    `tz` is the display offset in hours from UTC (typically the browser's).
    """
    day = date or date_type.today().isoformat()
    result = await state.usno.one_day(day, lat, lon, tz)
    return envelope(result, "usno")
