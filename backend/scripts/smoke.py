"""Phase 2 manual smoke test: one live call per keyless upstream source.

Exercises the proxy layer end-to-end (cache, rate limiter, logging) against
real APIs: NWS, Open-Meteo, USNO, CO-OPS, SWPC, USGS, Nominatim — then
repeats the NWS call to prove it is served from cache. Keyed sources
(NCEI, AirNow, FIRMS, AQS) are skipped unless configured.

Run:  python -m scripts.smoke   (from backend/, venv active)
"""

from __future__ import annotations

import asyncio
import sys
from collections.abc import Awaitable
from datetime import date

from app.config import get_settings
from app.deps import AppState, build_state
from app.obs import setup_logging
from app.upstream.base import FetchResult

LAT, LON = 38.9800, -76.9400  # College Park, MD — near NWS docs example


async def run_one(name: str, coro: Awaitable[FetchResult]) -> bool:
    try:
        result = await coro
        size = len(result.data) if hasattr(result.data, "__len__") else 1
        print(f"  OK   {name:28} from_cache={result.from_cache} items~{size}")
        return True
    except Exception as exc:
        print(f"  FAIL {name:28} {type(exc).__name__}: {exc}")
        return False


async def main() -> int:
    settings = get_settings()
    setup_logging(settings.log_level)
    state: AppState = build_state(settings)
    today = date.today().isoformat()
    ok = True
    try:
        ok &= await run_one("nws.points", state.nws.points(LAT, LON))
        ok &= await run_one("nws.points (cached)", state.nws.points(LAT, LON))
        ok &= await run_one(
            "open_meteo.forecast",
            state.open_meteo.forecast(LAT, LON, current=["temperature_2m"]),
        )
        ok &= await run_one("usno.one_day", state.usno.one_day(today, LAT, LON, -5))
        # CO-OPS observation products (water_level, mdapi) were 504ing during
        # Phase 2 (2026-07-17); predictions is the primary tide-widget need.
        begin = today.replace("-", "")
        ok &= await run_one("coops.predictions", state.coops.predictions("8443970", begin, begin))
        ok &= await run_one("swpc.planetary_k_index", state.swpc.planetary_k_index())
        ok &= await run_one(
            "usgs.instantaneous_by_site",
            state.usgs_water.instantaneous_by_site(["01646500"], period="P1D"),
        )
        ok &= await run_one("nominatim.search", state.nominatim.search("College Park, MD"))
    finally:
        await state.http.aclose()
    print("SMOKE " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
