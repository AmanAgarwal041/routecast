import logging
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from django.core.cache import cache

from .base import NoRoute, RoutingUnavailable, UpstreamRateLimited
from .fixtures.synthetic import CHICAGO, DENVER, line, tomtom_response, tomtom_route
from .tomtom import TomTomClient

KEY = "test-secret-key-123"


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()


def client(handler, key=KEY):
    return TomTomClient(key, httpx.Client(transport=httpx.MockTransport(handler)))


def test_parses_routes_joins_legs_and_sends_truck_params():
    seen = {}

    def handler(req: httpx.Request):
        seen.update(req.url.params)
        pts = line(DENVER, CHICAGO)
        return httpx.Response(200, json=tomtom_response(
            tomtom_route(pts, 1_600_000, 54_000, legs=2),
            tomtom_route(line(DENVER, CHICAGO, bow=1.0), 1_700_000, 58_000),
        ))

    dep = datetime.now(UTC) + timedelta(hours=3)
    routes = client(handler).calculate_routes(DENVER, CHICAGO, dep, 44_000)
    assert len(routes) == 2
    assert len(routes[0].points) == 61  # leg joint de-duplicated
    assert routes[0].time_marks[1] == (800_000.0, 29_700.0)
    assert seen["travelMode"] == "truck"
    assert seen["vehicleWeight"] == "19958"  # 44,000 lb in kg
    assert seen["maxAlternatives"] == "2"
    assert "departAt" in seen


def test_via_point_disables_alternatives_and_departure_now_omits_departat():
    seen = {}

    def handler(req):
        seen["path"] = req.url.path
        seen.update(req.url.params)
        return httpx.Response(200, json=tomtom_response(tomtom_route(line(DENVER, CHICAGO), 1, 1)))

    client(handler).calculate_routes(DENVER, CHICAGO, datetime.now(UTC), 20_000, via=(41.0, -96.0))
    assert seen["maxAlternatives"] == "0"
    assert "departAt" not in seen
    assert seen["path"].count(":") == 2  # origin:via:destination


@pytest.mark.parametrize("response,exc", [
    (httpx.Response(400, text='{"detailedError":{"code":"NO_ROUTE_FOUND"}}'), NoRoute),
    (httpx.Response(429, text="slow down"), UpstreamRateLimited),
    (httpx.Response(403, text="Developer Inactive"), RoutingUnavailable),
    (httpx.Response(503, text="upstream exploded at host-17"), RoutingUnavailable),
])
def test_error_mapping(response, exc):
    with pytest.raises(exc):
        client(lambda req: response).calculate_routes(DENVER, CHICAGO, datetime.now(UTC), 1000)


def test_timeout_maps_and_key_never_logged(caplog):
    def handler(req):
        raise httpx.ConnectTimeout("timed out", request=req)

    caplog.set_level(logging.INFO)
    with pytest.raises(RoutingUnavailable) as info:
        client(handler).calculate_routes(DENVER, CHICAGO, datetime.now(UTC), 1000)
    assert KEY not in caplog.text
    assert KEY not in str(info.value)
    assert info.value.__cause__ is None  # httpx error (whose message has the URL) is dropped


def test_missing_key_fails_closed():
    with pytest.raises(RoutingUnavailable):
        client(lambda r: httpx.Response(200, json={}), key="").search("denver")


def test_search_labels_and_dedupes():
    def handler(req):
        assert req.url.params["countrySet"] == "US,CA,AU"
        return httpx.Response(200, json={"results": [
            {"address": {"freeformAddress": "Denver, CO"}, "position": {"lat": 39.7, "lon": -105}},
            {"address": {"freeformAddress": "Denver, CO"}, "position": {"lat": 39.7, "lon": -105}},
            {"poi": {"name": "Pilot Travel Center"}, "address": {"freeformAddress": "Denver, CO"},
             "position": {"lat": 39.8, "lon": -104.9}},
        ]})

    places = client(handler).search("denver")
    assert [p.label for p in places] == ["Denver, CO", "Pilot Travel Center, Denver, CO"]


def test_identical_trip_is_served_from_cache():
    calls = []

    def handler(req):
        calls.append(req)
        return httpx.Response(200, json=tomtom_response(tomtom_route(line(DENVER, CHICAGO), 1, 1)))

    c = client(handler)
    now = datetime.now(UTC).replace(second=0, microsecond=0)
    dep = now.replace(minute=now.minute // 15 * 15) + timedelta(hours=2)  # start of a 15-min bucket
    c.calculate_routes(DENVER, CHICAGO, dep, 40_000)
    c.calculate_routes(DENVER, CHICAGO, dep + timedelta(minutes=1), 40_000)  # same 15-min bucket
    assert len(calls) == 1
    c.calculate_routes(DENVER, CHICAGO, dep, 30_000)  # different weight -> new request
    assert len(calls) == 2
