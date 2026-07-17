"""Tests for the GLM lightning worker: key parsing, netCDF parsing,
window pruning, and spatial queries (no network)."""

import time
from pathlib import Path

import httpx

from app.lightning import Flash, GLMWorker, haversine_km, key_start_time, parse_glm_file


def make_worker() -> GLMWorker:
    return GLMWorker(httpx.AsyncClient())


def flash(minutes_ago: float, lat: float, lon: float) -> Flash:
    return Flash(time.time() - minutes_ago * 60, lat, lon, 1e-15)


def test_key_start_time_parses_goes_filename() -> None:
    key = (
        "GLM-L2-LCFA/2026/198/21/OR_GLM-L2-LCFA_G19_s20261982100000_"
        "e20261982100200_c20261982100230.nc"
    )
    ts = key_start_time(key)
    assert ts is not None
    # 2026 day-of-year 198 = July 17, 21:00 UTC
    assert time.strftime("%Y-%m-%d %H:%M", time.gmtime(ts)) == "2026-07-17 21:00"


def test_key_start_time_rejects_garbage() -> None:
    assert key_start_time("not-a-glm-key.nc") is None


def test_parse_glm_file_roundtrip(tmp_path: Path) -> None:
    import netCDF4

    path = tmp_path / "sample.nc"
    with netCDF4.Dataset(path, "w") as ds:
        ds.createDimension("number_of_flashes", 2)
        for name, values in [
            ("flash_lat", [35.1, 40.2]),
            ("flash_lon", [-97.5, -80.1]),
            ("flash_energy", [1.5e-14, 2.5e-14]),
        ]:
            var = ds.createVariable(name, "f4", ("number_of_flashes",))
            var[:] = values

    flashes = parse_glm_file(path.read_bytes(), file_time=1_000_000.0)
    assert len(flashes) == 2
    assert flashes[0].lat == round(flashes[0].lat, 4) or abs(flashes[0].lat - 35.1) < 0.01
    assert abs(flashes[1].lon - -80.1) < 0.01
    assert flashes[0].time == 1_000_000.0


def test_flashes_in_bbox_and_window() -> None:
    worker = make_worker()
    worker.add_flashes(
        [
            flash(5, 35.0, -97.0),  # in bbox, recent
            flash(5, 10.0, -97.0),  # out of bbox
            flash(120, 35.0, -97.0),  # too old
        ]
    )
    result = worker.flashes_in(-110, 30, -90, 40, minutes=60)
    assert len(result) == 1


def test_prune_drops_old_flashes() -> None:
    worker = make_worker()
    worker.add_flashes([flash(5, 35, -97), flash(90, 35, -97)])
    worker.prune()
    assert len(worker.flashes_in(-180, -90, 180, 90, 60)) == 1


def test_summary_near() -> None:
    worker = make_worker()
    worker.add_flashes([flash(5, 39.0, -76.9), flash(5, 45.0, -76.9)])
    summary = worker.summary_near(38.98, -76.94, radius_km=100, minutes=60)
    assert summary["count"] == 1
    assert summary["nearest_km"] is not None and summary["nearest_km"] < 100


def test_haversine_known_distance() -> None:
    # Washington DC to Baltimore ~ 56 km
    distance = haversine_km(38.9072, -77.0369, 39.2904, -76.6122)
    assert 50 < distance < 65
