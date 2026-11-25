"""Heatmap grid restricted to the trip corridor (SPEC-001 FR-8).

A regular lat/lon grid over the routes' bounding box, kept only where a point is within
`buffer_km` of some route. Spacing grows until the kept count fits `max_points`, which bounds
the weather calls (<= 4 Open-Meteo batches) and the payload.

Nearness uses a spatial hash of route vertices resampled every ~2 km, so the check is
O(grid points) instead of O(grid points x route segments). Vertex spacing of 2 km means the
distance error is at most ~1 km, negligible against a 40 km buffer.
"""

from math import cos, floor, radians, sqrt

from .geo import KM_PER_MI, LatLon, cumulative_mi, local_km, resample

KM_PER_DEG_LAT = 111.32


def _bbox(routes: list[list[LatLon]], pad_km: float) -> tuple[float, float, float, float]:
    lats = [p[0] for r in routes for p in r]
    lons = [p[1] for r in routes for p in r]
    mid = radians((min(lats) + max(lats)) / 2)
    dlat = pad_km / KM_PER_DEG_LAT
    dlon = pad_km / (KM_PER_DEG_LAT * max(cos(mid), 0.2))
    return min(lats) - dlat, min(lons) - dlon, max(lats) + dlat, max(lons) + dlon


def _vertex_hash(routes: list[list[LatLon]], cell_deg: float) -> dict[tuple[int, int], list[LatLon]]:
    buckets: dict[tuple[int, int], list[LatLon]] = {}
    for route in routes:
        for p in resample(route, 2 / KM_PER_MI):
            buckets.setdefault((floor(p[0] / cell_deg), floor(p[1] / cell_deg)), []).append(p)
    return buckets


def corridor_grid(routes: list[list[LatLon]], buffer_km: float = 40.0,
                  max_points: int = 400) -> list[LatLon]:
    return corridor_grid_with_spacing(routes, buffer_km, max_points)[0]


def corridor_grid_with_spacing(routes: list[list[LatLon]], buffer_km: float = 40.0,
                               max_points: int = 400) -> tuple[list[LatLon], float]:
    """Grid points and the grid spacing in km (the client sizes its circles from it)."""
    routes = [r for r in routes if len(r) >= 2]
    if not routes:
        return [], 0.0
    s_lat, w_lon, n_lat, e_lon = _bbox(routes, buffer_km)
    mid_cos = max(cos(radians((s_lat + n_lat) / 2)), 0.2)

    # Bucket size (degrees) must cover the buffer in both axes for a 3x3 neighbourhood lookup.
    cell_deg = buffer_km / (KM_PER_DEG_LAT * mid_cos)
    buckets = _vertex_hash(routes, cell_deg)

    def near(p: LatLon) -> bool:
        bi, bj = floor(p[0] / cell_deg), floor(p[1] / cell_deg)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for v in buckets.get((bi + di, bj + dj), ()):
                    if local_km(p, v) <= buffer_km:
                        return True
        return False

    # Initial spacing from the corridor area (length x 2 x buffer) shared over max_points.
    length_km = max(cumulative_mi(r)[-1] for r in routes) * KM_PER_MI
    spacing_km = max(2.0, sqrt(max(length_km, 1.0) * 2 * buffer_km / max_points))
    while True:
        dlat = spacing_km / KM_PER_DEG_LAT
        dlon = spacing_km / (KM_PER_DEG_LAT * mid_cos)
        kept: list[LatLon] = []
        lat = s_lat
        while lat <= n_lat:
            lon = w_lon
            while lon <= e_lon:
                if near((lat, lon)):
                    kept.append((round(lat, 4), round(lon, 4)))
                lon += dlon
            lat += dlat
        if len(kept) <= max_points:
            return kept, round(spacing_km, 2)
        spacing_km *= 1.12
