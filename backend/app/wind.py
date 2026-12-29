"""Hourly wind speed, gust and direction in one shape, whatever the source.

Upstream data sources: NWS raw gridpoint data (its hourly forecast endpoint
has no numeric gusts) and Open-Meteo. Both report km/h and degrees.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta
from typing import Any

HOURS = 24
HOUR = timedelta(hours=1)

_DURATION = re.compile(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$")


def _interval(valid_time: str) -> tuple[datetime, datetime]:
    """'2026-12-27T11:00:00+00:00/PT3H' -> start and end."""
    start_text, _, duration = valid_time.partition("/")
    match = _DURATION.match(duration)
    if match is None:
        raise ValueError(f"unsupported duration in {valid_time!r}")
    days, hours, minutes = (int(g or 0) for g in match.groups())
    start = datetime.fromisoformat(start_text).astimezone(UTC)
    return start, start + timedelta(days=days, hours=hours, minutes=minutes)


def _value_at(layer: dict[str, Any] | None, when: datetime) -> float | None:
    for entry in (layer or {}).get("values", []):
        start, end = _interval(entry["validTime"])
        if start <= when < end:
            value: float | None = entry["value"]
            return value
    return None


def _hour(
    when: datetime, speed: float | None, gust: float | None, direction: float | None
) -> dict[str, Any]:
    return {
        "time": when.isoformat(),
        "speed_kmh": speed,
        "gust_kmh": gust,
        "direction_deg": direction,
    }


def from_nws_grid(grid: dict[str, Any], now: datetime) -> list[dict[str, Any]]:
    """The next 24 hours, starting with the current one. Hours without a wind
    speed are left out."""
    props = grid["properties"]
    first = now.astimezone(UTC).replace(minute=0, second=0, microsecond=0)
    hours = [
        _hour(when, *(_value_at(props.get(k), when) for k in KEYS_NWS))
        for when in (first + i * HOUR for i in range(HOURS))
    ]
    return [h for h in hours if h["speed_kmh"] is not None]


def from_open_meteo(forecast: dict[str, Any], now: datetime) -> list[dict[str, Any]]:
    """Same, from Open-Meteo's local-time columns."""
    hourly = forecast["hourly"]
    offset = timedelta(seconds=forecast["utc_offset_seconds"])
    hours = []
    for stamp, *values in zip(hourly["time"], *(hourly[k] for k in KEYS_OPEN_METEO), strict=True):
        when = datetime.fromisoformat(stamp).replace(tzinfo=UTC) - offset
        if when + HOUR > now and values[0] is not None:
            hours.append(_hour(when, *values))
    return hours[:HOURS]


# speed, gust, direction
KEYS_NWS = ("windSpeed", "windGust", "windDirection")
KEYS_OPEN_METEO = ("wind_speed_10m", "wind_gusts_10m", "wind_direction_10m")
