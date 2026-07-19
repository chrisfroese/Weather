"""Shared application state: HTTP client, cache, rate limiter, upstream clients.

No upstream data source. Built once at startup (see main.py lifespan) and
injected into routes via FastAPI dependencies.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import httpx
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.cache import Cache, MemoryCache, RedisCache
from app.config import Settings
from app.db import make_engine, make_sessionmaker
from app.lightning import GLMWorker
from app.ratelimit import RateLimiter
from app.upstream import (
    AirNowClient,
    AQSClient,
    COOPSClient,
    EPAUVClient,
    FIRMSClient,
    NCEIClient,
    NIFCClient,
    NominatimClient,
    NWPSClient,
    NWSClient,
    OpenMeteoAirClient,
    OpenMeteoArchiveClient,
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
    open_meteo_air: OpenMeteoAirClient
    open_meteo_archive: OpenMeteoArchiveClient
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
    nifc: NIFCClient
    nominatim: NominatimClient
    engine: AsyncEngine
    sessions: async_sessionmaker  # type: ignore[type-arg]
    glm_worker: GLMWorker | None = None


def build_state(settings: Settings) -> AppState:
    # 35s: USGS bbox and CO-OPS queries can exceed 20s from a cold upstream.
    # transport retries=2: retry connection *establishment* only (some NOAA/
    # USGS endpoints intermittently time out on TLS connect); never re-sends
    # a request that already reached the server.
    http = httpx.AsyncClient(
        timeout=httpx.Timeout(35.0, connect=10.0),
        follow_redirects=True,
        transport=httpx.AsyncHTTPTransport(retries=2),
    )
    cache: Cache = (
        RedisCache(settings.redis_url) if settings.redis_url else MemoryCache(FALLBACK_CACHE_FILE)
    )
    limiter = RateLimiter()
    engine = make_engine(settings.database_url)
    args = (http, cache, limiter, settings)

    return AppState(
        settings=settings,
        http=http,
        cache=cache,
        limiter=limiter,
        nws=NWSClient(*args),
        open_meteo=OpenMeteoClient(*args),
        open_meteo_air=OpenMeteoAirClient(*args),
        open_meteo_archive=OpenMeteoArchiveClient(*args),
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
        nifc=NIFCClient(*args),
        nominatim=NominatimClient(*args),
        engine=engine,
        sessions=make_sessionmaker(engine),
        glm_worker=GLMWorker(http) if settings.lightning_ingest else None,
    )


def get_state(request: Request) -> AppState:
    state: AppState = request.app.state.app_state
    return state
