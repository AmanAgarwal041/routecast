import time

from .corridor import corridor_grid
from .geo import local_km, resample


def test_points_stay_in_corridor_and_under_cap():
    # Denver -> Chicago-ish diagonal (~900 mi) so the bbox is much bigger than the corridor.
    route = [(39.74, -104.99), (41.0, -96.0), (41.88, -87.63)]
    t0 = time.perf_counter()
    grid = corridor_grid([route], buffer_km=40, max_points=400)
    elapsed = time.perf_counter() - t0
    assert 100 < len(grid) <= 400
    dense = resample(route, 1.0)
    for p in grid:
        assert min(local_km(p, v) for v in dense) <= 41
    assert elapsed < 1.5  # P8: the grid build is not the bottleneck


def test_empty_routes():
    assert corridor_grid([]) == []
