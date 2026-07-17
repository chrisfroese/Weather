"""GLM lightning ingest worker.

Upstream data source: NOAA GOES GLM Level-2 Lightning Cluster-Filter
Algorithm product (GLM-L2-LCFA) from the GOES-East (noaa-goes19) and
GOES-West (noaa-goes18) public S3 buckets under the NOAA Open Data
Dissemination program — free, no key, no API.
- NODD registry: https://registry.opendata.aws/collab/noaa/
- Dataset metadata: https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C01527

New ~20-second netCDF files appear every ~20 s per satellite. The worker
polls the bucket listing (S3 REST, list-type=2 — no SDK needed), downloads
new files, parses flash lat/lon/energy, and keeps a rolling 60-minute
in-memory window served by app/routers/lightning.py.
"""

from __future__ import annotations

import asyncio
import logging
import math
import re
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx

logger = logging.getLogger("lightning")

BUCKETS = ["noaa-goes19", "noaa-goes18"]  # GOES-East, GOES-West
PREFIX = "GLM-L2-LCFA"
WINDOW_MINUTES = 60
POLL_SECONDS = 60
_S3_NS = "{http://s3.amazonaws.com/doc/2006-03-01/}"

# e.g. OR_GLM-L2-LCFA_G19_s20261981234567_e..._c....nc  (sYYYYDDDHHMMSSt)
_START_RE = re.compile(r"_s(\d{4})(\d{3})(\d{2})(\d{2})(\d{2})")


@dataclass(frozen=True)
class Flash:
    time: float  # unix seconds (file start time; files span ~20 s)
    lat: float
    lon: float
    energy_j: float


def key_start_time(key: str) -> float | None:
    """Unix start time parsed from a GLM object key, or None."""
    match = _START_RE.search(key)
    if not match:
        return None
    year, doy, hour, minute, second = (int(g) for g in match.groups())
    dt = datetime(year, 1, 1, hour, minute, second, tzinfo=UTC) + timedelta(days=doy - 1)
    return dt.timestamp()


def parse_glm_file(payload: bytes, file_time: float) -> list[Flash]:
    """Extract flashes from a GLM-L2-LCFA netCDF payload."""
    import netCDF4

    flashes: list[Flash] = []
    with netCDF4.Dataset("inmemory.nc", mode="r", memory=payload) as ds:
        lats = ds.variables["flash_lat"][:]
        lons = ds.variables["flash_lon"][:]
        energies = ds.variables["flash_energy"][:]
        for lat, lon, energy in zip(lats, lons, energies, strict=True):
            flashes.append(Flash(file_time, float(lat), float(lon), float(energy)))
    return flashes


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    rad = math.radians
    a = (
        math.sin(rad(lat2 - lat1) / 2) ** 2
        + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.sin(rad(lon2 - lon1) / 2) ** 2
    )
    return 6371.0 * 2 * math.asin(math.sqrt(a))


class GLMWorker:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http
        self._flashes: list[Flash] = []
        self._seen: set[str] = set()
        self.last_poll_ok: float | None = None
        self.files_ingested = 0

    # -- data access ---------------------------------------------------------

    def flashes_in(
        self, west: float, south: float, east: float, north: float, minutes: int
    ) -> list[Flash]:
        cutoff = time.time() - minutes * 60
        return [
            f
            for f in self._flashes
            if f.time >= cutoff and south <= f.lat <= north and west <= f.lon <= east
        ]

    def summary_near(
        self, lat: float, lon: float, radius_km: float, minutes: int
    ) -> dict[str, float | int | None]:
        cutoff = time.time() - minutes * 60
        count = 0
        nearest: float | None = None
        for f in self._flashes:
            if f.time < cutoff:
                continue
            distance = haversine_km(lat, lon, f.lat, f.lon)
            if distance <= radius_km:
                count += 1
            if nearest is None or distance < nearest:
                nearest = distance
        return {"count": count, "nearest_km": round(nearest, 1) if nearest is not None else None}

    def add_flashes(self, flashes: list[Flash]) -> None:
        self._flashes.extend(flashes)

    def prune(self, now: float | None = None) -> None:
        cutoff = (now if now is not None else time.time()) - WINDOW_MINUTES * 60
        self._flashes = [f for f in self._flashes if f.time >= cutoff]
        if len(self._seen) > 10_000:
            self._seen.clear()  # keys age out of the window anyway

    # -- ingest loop ---------------------------------------------------------

    async def run(self) -> None:
        while True:
            try:
                await self.poll()
                self.last_poll_ok = time.time()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.warning("glm_poll_failed", exc_info=True)
            self.prune()
            await asyncio.sleep(POLL_SECONDS)

    async def poll(self) -> None:
        cutoff = time.time() - WINDOW_MINUTES * 60
        for bucket in BUCKETS:
            for key in await self._list_recent_keys(bucket):
                if key in self._seen:
                    continue
                file_time = key_start_time(key)
                if file_time is None or file_time < cutoff:
                    self._seen.add(key)
                    continue
                try:
                    response = await self._http.get(
                        f"https://{bucket}.s3.amazonaws.com/{key}", timeout=30.0
                    )
                    response.raise_for_status()
                    flashes = await asyncio.to_thread(parse_glm_file, response.content, file_time)
                except Exception:
                    logger.warning("glm_file_failed", extra={"key": key}, exc_info=True)
                    continue
                self._seen.add(key)
                self._flashes.extend(flashes)
                self.files_ingested += 1

    async def _list_recent_keys(self, bucket: str) -> list[str]:
        """Object keys for the current and previous UTC hour."""
        now = datetime.now(UTC)
        keys: list[str] = []
        for offset in (1, 0):
            hour = now - timedelta(hours=offset)
            prefix = f"{PREFIX}/{hour.year}/{hour.timetuple().tm_yday:03d}/{hour.hour:02d}/"
            response = await self._http.get(
                f"https://{bucket}.s3.amazonaws.com/",
                params={"list-type": "2", "prefix": prefix, "max-keys": "1000"},
                timeout=30.0,
            )
            response.raise_for_status()
            root = ET.fromstring(response.text)
            keys.extend(
                key.text
                for contents in root.iter(f"{_S3_NS}Contents")
                if (key := contents.find(f"{_S3_NS}Key")) is not None and key.text
            )
        return keys
