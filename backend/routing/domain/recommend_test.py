from .recommend import Segment, recommend, summarize
from .risk import RiskLevel as L


def route(*segs, duration=3600.0):
    segments = [Segment(m, lvl) for m, lvl in segs]
    return summarize(segments, sum(m for m, _ in segs), duration)


def test_summary_miles_and_average():
    s = route((10, L.LOW), (10, L.HIGH), (5, None), (0, L.MODERATE))
    assert s.miles_by_level == {"Low": 10, "Moderate": 0, "High": 10, "Severe": 0, "No Travel": 0}
    assert s.unknown_mi == 5
    assert s.avg_risk == 1.0  # (0*10 + 2*10) / 20 known miles
    assert s.peak_level == L.HIGH
    assert not s.has_no_travel


def test_zero_mile_no_travel_destination_still_flags():
    s = route((20, L.LOW), (0, L.NO_TRAVEL))
    assert s.has_no_travel


def pick(*routes):
    return recommend([(f"r{i}", f"Route {'ABC'[i]}", r) for i, r in enumerate(routes)])


def test_step_no_travel_beats_everything():
    a = route((50, L.NO_TRAVEL), duration=100)
    b = route((50, L.SEVERE), duration=9999)
    rec = pick(a, b)
    assert (rec.route_id, rec.decided_by) == ("r1", "no_travel")


def test_step_severe_miles():
    a = route((30, L.SEVERE), (70, L.LOW), duration=100)
    b = route((10, L.SEVERE), (90, L.HIGH), duration=999)
    rec = pick(a, b)
    assert (rec.route_id, rec.decided_by) == ("r1", "severe_miles")
    assert "10.0 mi vs 30.0 mi" in rec.reason


def test_step_high_miles():
    a = route((40, L.HIGH), (60, L.LOW), duration=100)
    b = route((20, L.HIGH), (80, L.MODERATE), duration=999)
    assert pick(a, b).decided_by == "high_miles"
    assert pick(a, b).route_id == "r1"


def test_step_average_risk():
    a = route((50, L.MODERATE), (50, L.LOW), duration=100)
    b = route((10, L.MODERATE), (90, L.LOW), duration=999)
    rec = pick(a, b)
    assert (rec.route_id, rec.decided_by) == ("r1", "avg_risk")
    assert rec.reason == "No high-risk weather on either route, and less moderate weather: 10 mi vs 50 mi on Route A."


def test_step_duration():
    a = route((100, L.LOW), duration=7200)
    b = route((100, L.LOW), duration=6000)
    rec = pick(a, b)
    assert (rec.route_id, rec.decided_by) == ("r1", "duration")
    assert "1 h 40 min vs 2 h 00 min" in rec.reason


def test_rounding_noise_does_not_decide():
    a = route((10.000001, L.SEVERE), duration=100)
    b = route((10.0, L.SEVERE), duration=200)
    assert pick(a, b).decided_by == "duration"
    assert pick(a, b).route_id == "r0"


def test_all_routes_no_travel_warns_and_picks_least_bad():
    a = route((30, L.NO_TRAVEL), duration=100)
    b = route((5, L.NO_TRAVEL), duration=200)
    rec = pick(a, b)
    assert rec.route_id == "r1"
    assert rec.warning == "ALL_ROUTES_NO_TRAVEL"
    assert rec.reason.startswith("Every route meets No-Travel weather")


def test_single_route():
    rec = pick(route((10, L.LOW)))
    assert rec.decided_by == "only_route"
