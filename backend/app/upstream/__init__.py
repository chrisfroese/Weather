"""Typed clients for every upstream data source.

Each module wraps one authoritative API cataloged in
docs/weather-apis-overview.md, going through the shared caching /
rate-limiting base client in `base.py`.
"""

from app.upstream.airnow import AirNowClient
from app.upstream.aqs import AQSClient
from app.upstream.base import FetchResult, UpstreamClient, UpstreamError
from app.upstream.coops import COOPSClient
from app.upstream.epa_uv import EPAUVClient
from app.upstream.firms import FIRMSClient
from app.upstream.ncei import NCEIClient
from app.upstream.nifc import NIFCClient
from app.upstream.nominatim import NominatimClient
from app.upstream.nwps import NWPSClient
from app.upstream.nws import NWSClient
from app.upstream.open_meteo import OpenMeteoClient
from app.upstream.open_meteo_air import OpenMeteoAirClient
from app.upstream.open_meteo_archive import OpenMeteoArchiveClient
from app.upstream.swpc import SWPCClient
from app.upstream.usgs_water import USGSWaterClient
from app.upstream.usno import USNOClient

__all__ = [
    "AQSClient",
    "AirNowClient",
    "COOPSClient",
    "EPAUVClient",
    "FIRMSClient",
    "FetchResult",
    "NCEIClient",
    "NIFCClient",
    "NWPSClient",
    "NWSClient",
    "NominatimClient",
    "OpenMeteoAirClient",
    "OpenMeteoArchiveClient",
    "OpenMeteoClient",
    "SWPCClient",
    "USGSWaterClient",
    "USNOClient",
    "UpstreamClient",
    "UpstreamError",
]
