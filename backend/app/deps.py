"""Shared application state: HTTP client, cache, rate limiter, upstream clients.

No upstream data source. Built once at startup (see main.py lifespan) and
injected into routes via FastAPI dependencies.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import httpx
from fastapi import Request

from app.cache import Cache, MemoryCache, RedisCache
from app.config import Settings
from app.ratelimit import RateLimiter
from app.upstream import (
    AirNowClient,
    AQSClient,
    COOPSClient,
    EPAUVClient,
    FIRMSClient,
    NCEIClient,
    NominatimClient,
    NWPSClient,
    NWSClient,
    OpenMeteoClient,
    SWPCClient,
    USGSWaterClient,
    USNOClient,
)

FALLBACK_CACHE_FILE = Path("data/cache_fallback.json")


@dataclass
class AppState:
    settings: Settings
    http: httpx.AsyncClient
    cache: Cache
    limiter: RateLimiter
    nws: NWSClient
    open_meteo: OpenMeteoClient
    ncei: NCEIClient
    airnow: AirNowClient
    aqs: AQSClient
    epa_uv: EPAUVClient
    usno: USNOClient
    usgs_water: USGSWaterClient
    nwps: NWPSClient
    coops: COOPSClient
    swpc: SWPCClient
    firms: FIRMSClient
    nominatim: NominatimClient


def build_state(settings: Settings) -> AppState:
    http = httpx.AsyncClient(timeout=httpx.Timeout(20.0), follow_redirects=True)
    cache: Cache = (
        RedisCache(settings.redis_url) if settings.redis_url else MemoryCache(FALLBACK_CACHE_FILE)
    )
    limiter = RateLimiter()
    args = (http, cache, limiter, settings)

    return AppState(
        settings=settings,
        http=http,
        cache=cache,
        limiter=limiter,
        nws=NWSClient(*args),
        open_meteo=OpenMeteoClient(*args),
        ncei=NCEIClient(*args),
        airnow=AirNowClient(*args),
        aqs=AQSClient(*args),
        epa_uv=EPAUVClient(*args),
        usno=USNOClient(*args),
        usgs_water=USGSWaterClient(*args),
        nwps=NWPSClient(*args),
        coops=COOPSClient(*args),
        swpc=SWPCClient(*args),
        firms=FIRMSClient(*args),
        nominatim=NominatimClient(*args),
    )


def get_state(request: Request) -> AppState:
    state: AppState = request.app.state.app_state
    return state
