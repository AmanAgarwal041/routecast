from datetime import UTC, datetime, timedelta

import pytest

from ..providers.fixtures.synthetic import CHICAGO, DENVER
from .fakes import FakeRouting, FakeWeather, provider_route
from .heatmap_service import HOURS, build_heatmap
from .plan_service import PlanInput, plan_trip

DEP = datetime.now(UTC).replace(microsecond=0) + timedelta(hours=2)


def inp(interval=25, load=35_000):
    return PlanInput(DENVER, CHICAGO, DEP, load, interval)


def three_routes():
    return [
        provider_route(DENVER, CHICAGO, 54_000),
        provider_route(DENVER, CHICAGO, 56_000, bow=1.5),
        provider_route(DENVER, CHICAGO, 58_000, bow=-1.5),
    ]


def test_three_routes_full_response():
    body, source = plan_trip(inp(), FakeRouting(three_routes()), FakeWeather())
    assert source == "live"
    assert [r["name"] for r in body["routes"]] == ["Route A", "Route B", "Route C"]
    r = body["routes"][0]
    cps = r["checkpoints"]
    assert cps[0]["offset_mi"] == 0 and cps[1]["offset_mi"] == pytest.approx(25, abs=0.05)
    assert cps[-1]["offset_mi"] == pytest.approx(r["distance_mi"], abs=0.05)
    assert all(c["level_label"] == "Low" for c in cps)
    # Index ranges tile the simplified geometry without gaps.
    for a, b in zip(cps, cps[1:], strict=False):
        assert a["range"][1] == b["range"][0]
    assert r["geometry"][0] == [round(DENVER[1], 5), round(DENVER[0], 5)]
    assert body["recommendation"]["route_id"] == "r0"
    assert body["recommendation"]["decided_by"] == "duration"
    assert len(body["notes"]) == 1 and body["notes"][0].startswith("Times assume non-stop driving")


def test_eta_uses_time_marks():
    body, _ = plan_trip(inp(interval=50), FakeRouting(three_routes()), FakeWeather())
    r = body["routes"][0]
    last = datetime.fromisoformat(r["checkpoints"][-1]["eta"])
    assert last == DEP + timedelta(seconds=54_000)
    assert r["arrival_time"] == r["checkpoints"][-1]["eta"]


def test_weather_drives_recommendation_and_load_rules():
    # Northern bow (route B) is calm; everything south of lat 40.6 has 40 mph wind.
    def wx(lat, lon):
        return (40.0, 0.0, 0.0) if lat < 40.6 else (5.0, 0.0, 0.0)

    routes = [provider_route(DENVER, CHICAGO, 54_000, bow=-1.5),
              provider_route(DENVER, CHICAGO, 60_000, bow=3.0)]
    heavy, _ = plan_trip(inp(load=45_000), FakeRouting(routes), FakeWeather(wx))
    a = heavy["routes"][0]
    assert a["summary"]["miles_by_level"]["Severe"] > 0  # 40 mph + 45,000 lb -> Severe
    assert heavy["recommendation"]["route_id"] == "r1"
    assert heavy["recommendation"]["decided_by"] == "severe_miles"
    light, _ = plan_trip(inp(load=20_000), FakeRouting(routes), FakeWeather(wx))
    assert light["routes"][0]["summary"]["miles_by_level"]["Severe"] == 0
    assert light["routes"][0]["summary"]["miles_by_level"]["High"] > 0


def test_duplicates_removed_and_via_retry_fills_up():
    dup = provider_route(DENVER, CHICAGO, 54_500)  # same corridor as primary
    via_route = provider_route(DENVER, CHICAGO, 60_000, bow=2.0)
    routing = FakeRouting([provider_route(DENVER, CHICAGO, 54_000), dup], via_results=[via_route])
    body, _ = plan_trip(inp(), routing, FakeWeather())
    assert len(body["routes"]) == 2
    assert body["notes"][0] == "Only 2 distinct truck routes found for this trip."
    assert routing.calls[0] is None and len(routing.calls) == 3  # primary + both via sides


def test_via_detour_too_long_is_rejected_and_failures_tolerated():
    slow = provider_route(DENVER, CHICAGO, 54_000 * 2, bow=2.0)
    routing = FakeRouting([provider_route(DENVER, CHICAGO, 54_000)], via_results=[slow])
    body, _ = plan_trip(inp(), routing, FakeWeather())
    assert len(body["routes"]) == 1
    assert body["recommendation"]["decided_by"] == "only_route"
    body, _ = plan_trip(inp(), FakeRouting([provider_route(DENVER, CHICAGO, 54_000)],
                                           fail_via=True), FakeWeather())
    assert len(body["routes"]) == 1


def test_one_weather_call_for_all_routes():
    weather = FakeWeather()
    plan_trip(inp(interval=10), FakeRouting(three_routes()), weather)
    assert weather.calls == 1


def test_heatmap_shape_and_classifier():
    route = provider_route(DENVER, CHICAGO, 54_000).points
    body, _ = build_heatmap([route], 45_000, FakeWeather(lambda lat, lon: (40.0, 0.0, 0.0)))
    assert len(body["hours"]) == HOURS
    assert 0 < len(body["lat"]) <= 150
    assert len(body["risk"]) == len(body["lat"]) and len(body["risk"][0]) == HOURS
    assert set(v for row in body["risk"] for v in row) == {3}  # Severe via load rule


def test_destination_weather_counts_in_miles():
    """Regression: a Moderate destination checkpoint owned 0 miles, so the verdict said
    'Some weather' while the risk bar showed 100% Low."""
    def wx(lat, lon):
        return (28.0, 0.0, 0.0) if lon > -88.0 else (5.0, 0.0, 0.0)  # windy only at Chicago

    body, _ = plan_trip(inp(), FakeRouting([provider_route(DENVER, CHICAGO, 54_000)]), FakeWeather(wx))
    s = body["routes"][0]["summary"]
    assert s["peak_label"] == "Moderate"
    assert s["miles_by_level"]["Moderate"] > 0


def test_short_trip_has_no_rest_note():
    body, _ = plan_trip(inp(), FakeRouting([provider_route(DENVER, CHICAGO, 6 * 3600)]), FakeWeather())
    assert not any(n.startswith("Times assume") for n in body["notes"])
