import pytest

from .geo import cumulative_mi, haversine_mi, point_at, resample, simplify


def test_haversine_known_distance():
    # Denver -> Chicago straight line ~ 920 mi
    assert haversine_mi((39.7392, -104.9903), (41.8781, -87.6298)) == pytest.approx(920, rel=0.01)


def test_point_at_clamps_and_interpolates():
    pts = [(0.0, 0.0), (0.0, 1.0)]
    cum = cumulative_mi(pts)
    assert point_at(pts, cum, -5) == pts[0]
    assert point_at(pts, cum, 1e9) == pts[-1]
    assert point_at(pts, cum, cum[-1] / 2) == pytest.approx((0.0, 0.5))


def test_resample_keeps_ends():
    pts = [(0.0, 0.0), (0.0, 1.0)]
    out = resample(pts, 10)
    assert out[0] == pts[0] and out[-1] == pts[-1]


def test_simplify_drops_collinear_keeps_corners():
    line = [(0.0, i / 1000) for i in range(1001)] + [(i / 1000, 1.0) for i in range(1, 1001)]
    out = simplify(line)
    assert out == [(0.0, 0.0), (0.0, 1.0), (1.0, 1.0)]
