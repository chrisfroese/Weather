"""Hard per-source rate limiting for upstream API calls.

No upstream data source. Enforces the published limits of each upstream API
as hard caps (fail closed with a helpful error rather than exceeding):
NWS ~1/30s per resource, NCEI 5/s and 10k/day, AirNow 500/hr,
Open-Meteo 10k/day, Nominatim 1/s. In-memory sliding windows — sufficient
for the single-process v1 deployment; a multi-worker deploy would need to
move these counters to Redis.
"""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Rule:
    limit: int
    window_seconds: float


SOURCE_RULES: dict[str, list[Rule]] = {
    "nws": [Rule(1, 30)],  # per-resource: callers key NWS checks by request path
    "ncei": [Rule(5, 1), Rule(10_000, 86_400)],
    "airnow": [Rule(500, 3_600)],
    "open-meteo": [Rule(10_000, 86_400)],
    "nominatim": [Rule(1, 1)],
}


class RateLimitExceeded(Exception):
    def __init__(self, source: str, retry_after_seconds: float) -> None:
        self.source = source
        self.retry_after_seconds = max(retry_after_seconds, 0.0)
        super().__init__(
            f"Hard rate limit for upstream '{source}' reached; "
            f"retry in {self.retry_after_seconds:.0f}s. Cached data is served when available."
        )


class RateLimiter:
    """Sliding-window limiter. `check()` records the request or raises."""

    def __init__(
        self,
        rules: dict[str, list[Rule]] | None = None,
        now: Callable[[], float] = time.monotonic,
    ) -> None:
        self._rules = SOURCE_RULES if rules is None else rules
        self._now = now
        self._events: dict[str, deque[float]] = {}

    def check(self, source: str, resource_key: str | None = None) -> None:
        """Record one request for `source`, or raise RateLimitExceeded.

        `resource_key` scopes the window (used by NWS, whose limit is
        per-resource); unkeyed sources share one window per source.
        """
        rules = self._rules.get(source)
        if not rules:
            return
        key = source if resource_key is None else f"{source}:{resource_key}"
        events = self._events.setdefault(key, deque())
        now = self._now()

        longest = max(rule.window_seconds for rule in rules)
        while events and events[0] <= now - longest:
            events.popleft()

        for rule in rules:
            in_window = [t for t in events if t > now - rule.window_seconds]
            if len(in_window) >= rule.limit:
                oldest_counted = in_window[-rule.limit]
                raise RateLimitExceeded(source, oldest_counted + rule.window_seconds - now)

        events.append(now)
