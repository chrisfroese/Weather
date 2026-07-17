"""Geocoding routes.

Upstream data source: OpenStreetMap Nominatim (see app/upstream/nominatim.py).
Attribution "© OpenStreetMap contributors" is rendered by the frontend.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state

router = APIRouter(prefix="/geocode", tags=["geocode"])


@router.get("/search")
async def search(
    q: Annotated[str, Query(min_length=2, max_length=200)],
    state: Annotated[AppState, Depends(get_state)],
) -> dict[str, Any]:
    result = await state.nominatim.search(q)
    return {"data": result.data, "meta": result.meta}


@router.get("/reverse")
async def reverse(
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    state: Annotated[AppState, Depends(get_state)],
) -> dict[str, Any]:
    result = await state.nominatim.reverse(lat, lon)
    return {"data": result.data, "meta": result.meta}
