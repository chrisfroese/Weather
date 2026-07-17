"""UV index routes.

Upstream data sources: EPA Envirofacts UV (primary; keyed by ZIP, so the
point is reverse-geocoded via Nominatim first). Open-Meteo daily
uv_index_max (CAMS-derived) is the fallback for non-U.S. points or when
no ZIP resolves — noted as a re-distribution source per the API overview.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.deps import AppState, get_state
from app.routers.util import envelope
from app.upstream.base import UpstreamError

router = APIRouter(prefix="/uv", tags=["uv"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lon = Annotated[float, Query(ge=-180, le=180)]


async def _zip_for(state: AppState, lat: float, lon: float) -> str | None:
    try:
        reverse = await state.nominatim.reverse(lat, lon)
        address: dict[str, Any] = reverse.data.get("address", {})
        postcode = str(address.get("postcode", ""))
        country = str(address.get("country_code", ""))
        if country == "us" and len(postcode) >= 5:
            return postcode[:5]
    except (UpstreamError, AttributeError):
        pass
    return None


@router.get("/daily")
async def daily(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    zip_code = await _zip_for(state, lat, lon)
    if zip_code is not None:
        try:
            result = await state.epa_uv.uv_daily(zip_code)
            return envelope(result, "epa-uv", zip=zip_code)
        except UpstreamError:
            pass
    result = await state.open_meteo.forecast(lat, lon, daily=["uv_index_max"])
    return envelope(result, "open-meteo")


@router.get("/hourly")
async def hourly(
    lat: Lat, lon: Lon, state: Annotated[AppState, Depends(get_state)]
) -> dict[str, Any]:
    zip_code = await _zip_for(state, lat, lon)
    if zip_code is not None:
        try:
            result = await state.epa_uv.uv_hourly(zip_code)
            return envelope(result, "epa-uv", zip=zip_code)
        except UpstreamError:
            pass
    result = await state.open_meteo.forecast(lat, lon, hourly=["uv_index"])
    return envelope(result, "open-meteo")
