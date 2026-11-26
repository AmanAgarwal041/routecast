"""Trip planning orchestration (SPEC-001 FR-1..FR-7).

routes (provider) -> distinct routes (+ via-point retry) -> checkpoints with ETAs
-> one batched weather fetch -> risk per checkpoint -> summaries -> recommendation.
All rules live in `domain/`; this module only wires them together and shapes the response.
"""

import logging
from bisect import bisect_left
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from math import cos, floor, radians

from ..domain.checkpoints import Checkpoint, TimeModel, sample_checkpoints
from ..domain.geo import KM_PER_MI, LatLon, cumulative_mi, local_km, resample, simplify
from ..domain.recommend import Segment, recommend, summarize
from ..domain.risk import LABELS, classify
from ..domain.weather import sample_at
from ..providers.base import ProviderError, ProviderRoute, RoutingProvider, WeatherProvider

log = logging.getLogger("routecast.plan")

TARGET_ROUTES = 3
DUPLICATE_OVERLAP = 0.90  # share of a route within 200 m of another -> same route
MAX_DETOUR = 1.5  # a via-point alternative may take at most 1.5x the fastest route's time
FORECAST_HORIZON = timedelta(days=15)  # Open-Meteo serves 16 days; keep a safety margin
# ETAs are the routing provider's non-stop times (user decision 2026-11-26: document, don't model
# hours-of-service rest). Trips longer than the first mandatory US break (8 h) get a note.
REST_BREAK_AFTER_S = 8 * 3600


@dataclass(frozen=True)
class PlanInput:
    origin: LatLon
    destination: LatLon
    departure: datetime
    load_lb: float
    interval_mi: int


# ---------- distinct routes ----------

def _overlap(candidate: list[LatLon], other: list[LatLon]) -> float:
    """Share of `candidate` (sampled every ~1 km) lying within 200 m of `other`."""
    cell = 0.005  # degrees (~500 m), hash cell for `other`'s vertices
    buckets: dict[tuple[int, int], list[LatLon]] = {}
    for p in resample(other, 0.1):  # ~160 m spacing
        buckets.setdefault((floor(p[0] / cell), floor(p[1] / cell)), []).append(p)
    samples = resample(candidate, 1 / KM_PER_MI)
    near = 0
    for p in samples:
        bi, bj = floor(p[0] / cell), floor(p[1] / cell)
        if any(local_km(p, v) <= 0.2 for di in (-1, 0, 1) for dj in (-1, 0, 1)
               for v in buckets.get((bi + di, bj + dj), ())):
            near += 1
    return near / len(samples)


def _add_distinct(kept: list[ProviderRoute], candidates: list[ProviderRoute]) -> None:
    for c in candidates:
        if len(c.points) < 2:
            continue
        if all(_overlap(c.points, k.points) < DUPLICATE_OVERLAP for k in kept):
            kept.append(c)


def _via_points(route: ProviderRoute, origin: LatLon, destination: LatLon) -> list[LatLon]:
    """Points offset perpendicular from the primary route's midpoint, one on each side.

    Offset = 15% of the straight-line trip length, which nudges the router onto a genuinely
    different corridor without producing an absurd detour.
    """
    cum = cumulative_mi(route.points)
    mid = route.points[bisect_left(cum, cum[-1] / 2)]
    k = cos(radians(mid[0]))
    dx, dy = (destination[1] - origin[1]) * k, destination[0] - origin[0]
    norm = (dx * dx + dy * dy) ** 0.5 or 1.0
    px, py = -dy / norm, dx / norm  # unit perpendicular (in local degrees)
    off = 0.15 * norm
    return [(mid[0] + py * off * s, mid[1] + px * off / k * s) for s in (1, -1)]


def find_routes(inp: PlanInput, routing: RoutingProvider) -> list[ProviderRoute]:
    routes: list[ProviderRoute] = []
    _add_distinct(routes, routing.calculate_routes(inp.origin, inp.destination, inp.departure,
                                                   inp.load_lb))
    if len(routes) < TARGET_ROUTES:
        fastest = min(r.travel_time_s for r in routes)
        for via in _via_points(routes[0], inp.origin, inp.destination):
            if len(routes) >= TARGET_ROUTES:
                break
            try:
                extra = routing.calculate_routes(inp.origin, inp.destination, inp.departure,
                                                 inp.load_lb, via=via)
            except ProviderError as exc:  # best effort: keep what we have, but say so in logs
                log.warning("via-point alternative failed: %s", exc.code)
                continue
            _add_distinct(routes, [r for r in extra if r.travel_time_s <= fastest * MAX_DETOUR])
    return sorted(routes, key=lambda r: r.travel_time_s)[:TARGET_ROUTES]


# ---------- response shaping ----------

def _iso(t: datetime) -> str:
    return t.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _geometry(points: list[LatLon], total_mi: float, cps: list[Checkpoint]
              ) -> tuple[list[list[float]], list[tuple[int, int]]]:
    """Simplified [lon, lat] line plus, per checkpoint, the vertex index range it owns."""
    line = simplify(points)
    cum = cumulative_mi(line)
    scale = cum[-1] / total_mi if total_mi else 0.0
    def vertex(mi: float) -> int:
        return min(bisect_left(cum, mi * scale), len(line) - 1)

    # Each checkpoint colours the stretch it stands for (centred on it, see Checkpoint).
    ranges = [(vertex(cp.start_mi), vertex(cp.end_mi)) for cp in cps]
    return [[round(p[1], 5), round(p[0], 5)] for p in line], ranges


def plan_trip(inp: PlanInput, routing: RoutingProvider, weather: WeatherProvider
              ) -> tuple[dict, str]:
    routes = find_routes(inp, routing)

    per_route = []
    for r in routes:
        tm = TimeModel(r.time_marks, r.length_m, r.travel_time_s)
        per_route.append((r, sample_checkpoints(r.points, inp.interval_mi, inp.departure, tm)))

    all_cps = [cp for _, cps in per_route for cp in cps]
    horizon = datetime.now(UTC) + FORECAST_HORIZON
    start = min(cp.eta for cp in all_cps)
    end = min(max(cp.eta for cp in all_cps), horizon)
    series, source = weather.hourly([(cp.lat, cp.lon) for cp in all_cps], start, end)

    out_routes, ranked_input, si = [], [], 0
    for n, (r, cps) in enumerate(per_route):
        name = f"Route {'ABC'[n]}"
        total_mi = cumulative_mi(r.points)[-1]
        geometry, ranges = _geometry(r.points, total_mi, cps)
        segments, cp_out = [], []
        for cp, rng in zip(cps, ranges, strict=True):
            sample = sample_at(series[si], cp.eta) if cp.eta <= horizon else None
            si += 1
            risk = classify(sample.wind_mph, sample.rain_in_hr, sample.snow_in_hr,
                            inp.load_lb) if sample else None
            level = risk.level if risk else None
            segments.append(Segment(cp.segment_mi, level))
            cp_out.append({
                "index": cp.index,
                "lat": round(cp.lat, 5),
                "lon": round(cp.lon, 5),
                "offset_mi": round(cp.offset_mi, 2),
                "eta": _iso(cp.eta),
                # Already quantized to display precision (domain/weather.quantize).
                "weather": None if not sample else {
                    "wind_mph": sample.wind_mph,
                    "gust_mph": sample.gust_mph,
                    "rain_in_hr": sample.rain_in_hr,
                    "snow_in_hr": sample.snow_in_hr,
                },
                "level": int(level) if level is not None else None,
                "level_label": LABELS[level] if level is not None else "Unknown",
                "drivers": risk.drivers if risk else ["No forecast available for this time"],
                "range": list(rng),
            })
        summary = summarize(segments, total_mi, r.travel_time_s)
        arrival = inp.departure + timedelta(seconds=r.travel_time_s)
        route_id = f"r{n}"
        ranked_input.append((route_id, name, summary))
        out_routes.append({
            "id": route_id,
            "name": name,
            "geometry": geometry,
            "distance_mi": round(total_mi, 1),
            "duration_s": round(r.travel_time_s),
            "departure_time": _iso(inp.departure),
            "arrival_time": _iso(arrival),
            "summary": {
                "miles_by_level": summary.miles_by_level,
                "unknown_mi": summary.unknown_mi,
                "avg_risk": summary.avg_risk,
                "peak_level": int(summary.peak_level),
                "peak_label": LABELS[summary.peak_level],
                "has_no_travel": summary.has_no_travel,
            },
            "checkpoints": cp_out,
        })

    rec = recommend(ranked_input)
    notes = []
    if len(out_routes) < TARGET_ROUTES:
        notes.append(f"Only {len(out_routes)} distinct truck route"
                     f"{'s' if len(out_routes) != 1 else ''} found for this trip.")
    if max(r["duration_s"] for r in out_routes) > REST_BREAK_AFTER_S:
        notes.append("Times assume non-stop driving. Required rest breaks will make you reach later "
                     "checkpoints later than shown, so check the weather slider for later hours too.")
    if any(r["summary"]["unknown_mi"] > 0 for r in out_routes):
        notes.append("Part of the trip is beyond the weather forecast range and is marked Unknown.")
    body = {
        "routes": out_routes,
        "recommendation": {
            "route_id": rec.route_id,
            "decided_by": rec.decided_by,
            "reason": rec.reason,
            "warning": rec.warning,
            "order": rec.order,
        },
        "load_weight_lb": inp.load_lb,
        "interval_miles": inp.interval_mi,
        "notes": notes,
    }
    return body, source
