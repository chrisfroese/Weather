"""Tests for the hard per-source rate limiter."""

import pytest

from app.ratelimit import RateLimiter, RateLimitExceeded, Rule


class Clock:
    def __init__(self) -> None:
        self.t = 0.0

    def __call__(self) -> float:
        return self.t


def make_limiter(clock: Clock) -> RateLimiter:
    return RateLimiter(
        rules={
            "nws": [Rule(1, 30)],
            "ncei": [Rule(5, 1), Rule(10, 86_400)],
        },
        now=clock,
    )


def test_denies_second_request_within_window() -> None:
    clock = Clock()
    limiter = make_limiter(clock)
    limiter.check("nws", "/points/38,-76")
    with pytest.raises(RateLimitExceeded) as exc_info:
        limiter.check("nws", "/points/38,-76")
    assert exc_info.value.retry_after_seconds > 0


def test_per_resource_keys_are_independent() -> None:
    clock = Clock()
    limiter = make_limiter(clock)
    limiter.check("nws", "/points/38,-76")
    limiter.check("nws", "/points/40,-105")  # different resource: allowed


def test_allows_again_after_window_expires() -> None:
    clock = Clock()
    limiter = make_limiter(clock)
    limiter.check("nws", "/x")
    clock.t = 30.1
    limiter.check("nws", "/x")


def test_burst_limit_and_secondary_daily_limit() -> None:
    clock = Clock()
    limiter = make_limiter(clock)
    for i in range(5):
        clock.t = i * 0.1
        limiter.check("ncei")
    with pytest.raises(RateLimitExceeded):
        limiter.check("ncei")  # 6th within 1s: burst limit

    # spread out to satisfy 5/s but exhaust the 10/day cap
    for i in range(5):
        clock.t = 10 + i * 2
        limiter.check("ncei")
    clock.t = 30
    with pytest.raises(RateLimitExceeded):
        limiter.check("ncei")


def test_unknown_source_is_unlimited() -> None:
    limiter = make_limiter(Clock())
    for _ in range(100):
        limiter.check("swpc")
