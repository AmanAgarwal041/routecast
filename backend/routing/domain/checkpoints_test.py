from datetime import UTC, datetime, timedelta

import pytest

from .checkpoints import TimeModel, sample_checkpoints
from .geo import cumulative_mi, haversine_mi

DEP = datetime(2026, 12, 1, 8, 0, tzinfo=UTC)


def straight_line(miles: float, steps: int = 200) -> list[tuple[float, float]]:
    """Points due north from (40, -100); 1 deg latitude ~= 69.09 mi."""
    deg = miles / 69.093
    return [(40 + deg * i / steps, -100.0) for i in range(steps + 1)]


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_spacing_and_destination(interval):
    pts = straight_line(237)
    total = cumulative_mi(pts)[-1]
    tm = TimeModel([], total * 1609.344, 4 * 3600)
    cps = sample_checkpoints(pts, interval, DEP, tm)
    for k, cp in enumerate(cps[:-1]):
        assert cp.offset_mi == pytest.approx(k * interval, abs=0.05)
    assert cps[-1].offset_mi == pytest.approx(total)
    assert (cps[-1].lat, cps[-1].lon) == pts[-1]
    # Stretches are centred on each checkpoint and tile the whole route exactly.
    assert sum(cp.segment_mi for cp in cps) == pytest.approx(total)
    assert cps[0].start_mi == 0 and cps[-1].end_mi == pytest.approx(total)
    assert cps[0].segment_mi == pytest.approx(interval / 2)
    assert cps[-1].segment_mi > 0  # regression: destination weather must count in the totals
    for a, b in zip(cps, cps[1:], strict=False):
        assert a.end_mi == pytest.approx(b.start_mi)


def test_points_are_on_route_at_offset():
    pts = [(40.0, -100.0), (40.0, -99.0), (41.0, -99.0)]  # L-shape
    tm = TimeModel([], cumulative_mi(pts)[-1] * 1609.344, 3600)
    cps = sample_checkpoints(pts, 25, DEP, tm)
    for cp in cps:
        # Distance from start along the L equals the offset.
        first_leg = haversine_mi(pts[0], pts[1])
        if cp.offset_mi <= first_leg:
            assert haversine_mi(pts[0], (cp.lat, cp.lon)) == pytest.approx(cp.offset_mi, rel=1e-3)


def test_short_trip_has_origin_and_destination_only():
    pts = straight_line(6)
    tm = TimeModel([], cumulative_mi(pts)[-1] * 1609.344, 600)
    cps = sample_checkpoints(pts, 10, DEP, tm)
    assert [round(c.offset_mi, 2) for c in cps] == [0.0, pytest.approx(6, abs=0.01)]


def test_eta_follows_non_uniform_time_marks():
    # 100 km route: first 50 km take 2 h (city), last 50 km take 30 min (highway).
    tm = TimeModel([(50_000, 7_200)], 100_000, 9_000)
    assert tm.elapsed_s(25_000) == pytest.approx(3_600)
    assert tm.elapsed_s(75_000) == pytest.approx(8_100)
    assert tm.elapsed_s(100_000) == pytest.approx(9_000)


def test_eta_uses_provider_length_scale():
    pts = straight_line(100)
    poly_mi = cumulative_mi(pts)[-1]
    # Provider says the road is 2% longer than our polyline; midpoint ETA must still be half.
    tm = TimeModel([], poly_mi * 1609.344 * 1.02, 7_200)
    cps = sample_checkpoints(pts, 50, DEP, tm)
    expected = DEP + timedelta(seconds=7_200 * 50 / poly_mi)
    assert abs((cps[1].eta - expected).total_seconds()) < 1


def test_time_model_ignores_bad_marks():
    # Duplicate offset, time going backwards, negative offset: all dropped.
    tm = TimeModel([(50, 10), (50, 20), (60, 5), (-5, 1)], 100, 100)
    assert tm.elapsed_s(50) == pytest.approx(10)
    assert tm.elapsed_s(75) == pytest.approx(55)
    assert tm.elapsed_s(100) == pytest.approx(100)
