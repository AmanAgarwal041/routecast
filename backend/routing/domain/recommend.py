"""Route summaries and the recommendation (SPEC-001 FR-6, FR-7, AC-5).

Ranking, in order: No-Travel miles (a safety guard: a route the rules forbid never beats one
they allow), Severe miles, High miles, distance-weighted average risk, travel time.
Values are rounded before comparing so floating-point noise never decides the winner.
"""

from dataclasses import dataclass

from .risk import LABELS, RiskLevel


@dataclass(frozen=True)
class Segment:
    miles: float
    level: RiskLevel | None  # None = no forecast available (beyond the horizon)


@dataclass(frozen=True)
class RouteSummary:
    distance_mi: float
    duration_s: float
    miles_by_level: dict[str, float]
    unknown_mi: float
    avg_risk: float
    peak_level: RiskLevel
    has_no_travel: bool


@dataclass(frozen=True)
class Recommendation:
    route_id: str
    decided_by: str
    reason: str
    warning: str | None
    order: list[str]


def summarize(segments: list[Segment], distance_mi: float, duration_s: float) -> RouteSummary:
    miles = {lvl: 0.0 for lvl in RiskLevel}
    unknown = 0.0
    for seg in segments:
        if seg.level is None:
            unknown += seg.miles
        else:
            miles[seg.level] += seg.miles
    known = sum(miles.values())
    levels = [s.level for s in segments if s.level is not None]
    if known > 0:
        avg = sum(int(lvl) * m for lvl, m in miles.items()) / known
    else:  # e.g. a trip shorter than one checkpoint segment: use the checkpoint levels
        avg = sum(levels) / len(levels) if levels else 0.0
    peak = max(levels, default=RiskLevel.LOW)
    return RouteSummary(
        distance_mi=distance_mi,
        duration_s=duration_s,
        miles_by_level={LABELS[lvl]: round(m, 1) for lvl, m in miles.items()},
        unknown_mi=round(unknown, 1),
        avg_risk=round(avg, 2),
        peak_level=peak,
        has_no_travel=miles[RiskLevel.NO_TRAVEL] > 0 or RiskLevel.NO_TRAVEL in levels,
    )


STEPS = ["no_travel", "no_travel_miles", "severe_miles", "high_miles", "avg_risk", "duration"]


def _key(s: RouteSummary) -> tuple:
    # A No-Travel checkpoint can own 0 miles (the destination), so the flag ranks first.
    return (
        int(s.has_no_travel),
        round(s.miles_by_level["No Travel"], 1),
        round(s.miles_by_level["Severe"], 1),
        round(s.miles_by_level["High"], 1),
        round(s.avg_risk, 2),
        round(s.duration_s),
    )


def _fmt_duration(sec: float) -> str:
    h, m = divmod(round(sec / 60), 60)
    return f"{h} h {m:02d} min" if h else f"{m} min"


def _reason(step: str, best: tuple, other: tuple, other_name: str) -> str:
    i = STEPS.index(step)
    a, b = best[i], other[i]
    if step == "no_travel":
        return f"Avoids No-Travel weather that {other_name} runs into."
    if step == "no_travel_miles":
        return f"Fewest No-Travel miles: {a:.1f} mi vs {b:.1f} mi on {other_name}."
    if step == "severe_miles":
        return f"Fewest severe-weather miles: {a:.1f} mi vs {b:.1f} mi on {other_name}."
    if step == "high_miles":
        return f"Same severe exposure, fewer high-risk miles: {a:.1f} mi vs {b:.1f} mi on {other_name}."
    return f"Weather risk is the same, so the fastest: {_fmt_duration(a)} vs {_fmt_duration(b)} on {other_name}."


def _calmer_reason(best: RouteSummary, other: RouteSummary, other_name: str) -> str:
    """Average-risk step in driver terms. Earlier steps tie on No-Travel/Severe/High miles, so the
    difference comes from Moderate weather."""
    a, b = best.miles_by_level["Moderate"], other.miles_by_level["Moderate"]
    worse = best.miles_by_level["High"] + best.miles_by_level["Severe"]
    lead = "No high-risk weather on either route" if worse == 0 else "Same severe and high-risk miles"
    return f"{lead}, and less moderate weather: {a:.0f} mi vs {b:.0f} mi on {other_name}."


def recommend(routes: list[tuple[str, str, RouteSummary]]) -> Recommendation:
    """routes: (id, display name, summary). Returns the best route and why."""
    ranked = sorted(routes, key=lambda r: _key(r[2]))
    best_id, _, best = ranked[0]
    warning = "ALL_ROUTES_NO_TRAVEL" if all(r[2].has_no_travel for r in routes) else None
    if len(ranked) == 1:
        return Recommendation(best_id, "only_route", "This is the only truck route found.",
                              warning, [best_id])
    k_best, (_, second_name, second) = _key(best), ranked[1]
    k_second = _key(second)
    step = next((s for s, x, y in zip(STEPS, k_best, k_second, strict=True) if x != y), None)
    if step is None:
        reason = f"Same risk and travel time as {second_name}; either route is fine."
        step = "tie"
    else:
        reason = (_calmer_reason(best, second, second_name) if step == "avg_risk"
                  else _reason(step, k_best, k_second, second_name))
    if warning:
        reason = "Every route meets No-Travel weather. Consider delaying departure. " + reason
    return Recommendation(best_id, step, reason, warning, [r[0] for r in ranked])
