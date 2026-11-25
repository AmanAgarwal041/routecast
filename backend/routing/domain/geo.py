"""Geometry helpers on (lat, lon) tuples. Pure functions, no I/O.

Distances use the haversine formula (great-circle), which is accurate to well under 0.5%
for road-scale segments and is what the checkpoint spacing (SPEC-001 FR-3) is measured in.
"""

from bisect import bisect_right
from math import asin, cos, radians, sin, sqrt

LatLon = tuple[float, float]

EARTH_RADIUS_MI = 3958.7613
KM_PER_MI = 1.609344


def haversine_mi(a: LatLon, b: LatLon) -> float:
    lat1, lon1, lat2, lon2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * asin(min(1.0, sqrt(h)))


def cumulative_mi(points: list[LatLon]) -> list[float]:
    """Distance from the first point to each point along the polyline."""
    out = [0.0]
    for prev, cur in zip(points, points[1:], strict=False):
        out.append(out[-1] + haversine_mi(prev, cur))
    return out


def point_at(points: list[LatLon], cum: list[float], d_mi: float) -> LatLon:
    """Point at distance d_mi along the polyline (linear inside a segment; clamped to ends)."""
    if d_mi <= 0:
        return points[0]
    if d_mi >= cum[-1]:
        return points[-1]
    i = bisect_right(cum, d_mi) - 1
    seg = cum[i + 1] - cum[i]
    t = 0.0 if seg == 0 else (d_mi - cum[i]) / seg
    a, b = points[i], points[i + 1]
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def resample(points: list[LatLon], spacing_mi: float) -> list[LatLon]:
    """Evenly spaced points along the polyline (always keeps both ends)."""
    if len(points) < 2:
        return list(points)
    cum = cumulative_mi(points)
    total = cum[-1]
    n = max(1, int(total // spacing_mi))
    out = [point_at(points, cum, k * spacing_mi) for k in range(n + 1)]
    if total - n * spacing_mi > 1e-9:
        out.append(points[-1])
    return out


def local_km(a: LatLon, b: LatLon) -> float:
    """Fast equirectangular distance in km; fine for the < 100 km comparisons in the corridor."""
    mean_lat = radians((a[0] + b[0]) / 2)
    dx = radians(b[1] - a[1]) * cos(mean_lat)
    dy = radians(b[0] - a[0])
    return EARTH_RADIUS_MI * KM_PER_MI * sqrt(dx * dx + dy * dy)


def simplify(points: list[LatLon], tolerance_km: float = 0.015) -> list[LatLon]:
    """Douglas-Peucker on a local planar projection (iterative, no recursion limit).

    Provider polylines can carry 10k+ vertices; 15 m tolerance keeps the line on the road at
    street zoom while cutting the payload several-fold (P4).
    """
    n = len(points)
    if n < 3:
        return list(points)
    lat0 = radians(points[0][0])
    k = EARTH_RADIUS_MI * KM_PER_MI
    xy = [(radians(p[1]) * cos(lat0) * k, radians(p[0]) * k) for p in points]
    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    tol2 = tolerance_km * tolerance_km
    while stack:
        s, e = stack.pop()
        (x1, y1), (x2, y2) = xy[s], xy[e]
        dx, dy = x2 - x1, y2 - y1
        seg2 = dx * dx + dy * dy
        best, best_i = -1.0, -1
        for i in range(s + 1, e):
            px, py = xy[i]
            if seg2 == 0:
                d2 = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / seg2))
                d2 = (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2
            if d2 > best:
                best, best_i = d2, i
        if best > tol2:
            keep[best_i] = True
            stack.append((s, best_i))
            stack.append((best_i, e))
    return [p for p, kept in zip(points, keep, strict=True) if kept]
