from datetime import UTC, datetime, timedelta

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from ..providers.base import Place, RoutingUnavailable, WeatherUnavailable
from ..providers.fixtures.synthetic import CHICAGO, DENVER
from ..services.fakes import FakeRouting, FakeWeather, provider_route
from . import views

REAL_WEATHER_PROVIDER = views.weather_provider

SYDNEY = (-33.8688, 151.2093)


@pytest.fixture(autouse=True)
def setup(monkeypatch):
    cache.clear()
    monkeypatch.setattr(views, "routing_provider", lambda: FakeRouting(
        [provider_route(DENVER, CHICAGO, 54_000), provider_route(DENVER, CHICAGO, 56_000, bow=1.5),
         provider_route(DENVER, CHICAGO, 58_000, bow=-1.5)]))
    monkeypatch.setattr(views, "weather_provider", lambda supplied=None: FakeWeather())


def body(**over):
    b = {
        "origin": {"lat": DENVER[0], "lon": DENVER[1], "label": "Denver"},
        "destination": {"lat": CHICAGO[0], "lon": CHICAGO[1], "label": "Chicago"},
        "departure_time": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
        "load_weight_lb": 35000,
        "interval_miles": 25,
    }
    b.update(over)
    return b


def test_plan_ok_with_source_header():
    resp = APIClient().post("/api/v1/plan", body(), format="json")
    assert resp.status_code == 200
    assert resp["X-Data-Source"] == "live"
    assert len(resp.json()["routes"]) == 3


@pytest.mark.parametrize("over,field", [
    ({"load_weight_lb": 90000}, "load_weight_lb"),
    ({"interval_miles": 30}, "interval_miles"),
    ({"departure_time": (datetime.now(UTC) - timedelta(hours=3)).isoformat()}, "departure_time"),
    ({"departure_time": (datetime.now(UTC) + timedelta(days=20)).isoformat()}, "departure_time"),
    ({"destination": {"lat": SYDNEY[0], "lon": SYDNEY[1]}}, "destination"),
    ({"origin": {"lat": 51.5, "lon": -0.12}}, "origin"),
    ({"destination": {"lat": DENVER[0], "lon": DENVER[1]}}, "destination"),
])
def test_plan_validation_problem_details(over, field):
    resp = APIClient().post("/api/v1/plan", body(**over), format="json")
    assert resp.status_code == 400
    assert resp["Content-Type"].startswith("application/problem+json")
    data = resp.json()
    assert data["code"] == "VALIDATION_ERROR"
    assert field in data["errors"]


def test_australia_trip_is_accepted():
    melbourne = {"lat": -37.8136, "lon": 144.9631}
    resp = APIClient().post("/api/v1/plan", body(
        origin={"lat": SYDNEY[0], "lon": SYDNEY[1]}, destination=melbourne), format="json")
    assert resp.status_code == 200


@pytest.mark.parametrize("exc,code,status", [
    (RoutingUnavailable, "ROUTING_UNAVAILABLE", 502),
    (WeatherUnavailable, "WEATHER_UNAVAILABLE", 502),
])
def test_upstream_failure_is_stable_code_without_upstream_text(monkeypatch, exc, code, status):
    class Boom:
        def calculate_routes(self, *a, **k):
            raise exc()

        def hourly(self, *a, **k):
            raise exc()

    monkeypatch.setattr(views, "routing_provider", lambda: Boom()) if exc is RoutingUnavailable \
        else monkeypatch.setattr(views, "weather_provider", lambda supplied=None: Boom())
    resp = APIClient().post("/api/v1/plan", body(), format="json")
    assert resp.status_code == status
    data = resp.json()
    assert data["code"] == code
    assert set(data) == {"type", "title", "status", "code"}


def test_malformed_json():
    resp = APIClient().post("/api/v1/plan", "{nope", content_type="application/json")
    assert resp.status_code == 400 and resp.json()["code"] == "VALIDATION_ERROR"


def test_heatmap_endpoint():
    line = [[DENVER[1], DENVER[0]], [CHICAGO[1], CHICAGO[0]]]
    resp = APIClient().post("/api/v1/heatmap", {"routes": [line], "load_weight_lb": 30000},
                            format="json")
    assert resp.status_code == 200
    assert len(resp.json()["hours"]) == 49


def test_geocode_caches(monkeypatch):
    calls = []

    class Geo:
        def search(self, q):
            calls.append(q)
            return [Place("Denver, CO", 39.7, -105.0)]

    monkeypatch.setattr(views, "routing_provider", lambda: Geo())
    c = APIClient()
    assert c.get("/api/v1/geocode", {"q": "Denver"}).json()["results"][0]["label"] == "Denver, CO"
    r2 = c.get("/api/v1/geocode", {"q": "denver"})
    assert r2["X-Data-Source"] == "cache" and len(calls) == 1
    assert c.get("/api/v1/geocode", {"q": "de"}).status_code == 400


def test_health():
    data = APIClient().get("/api/v1/health").json()
    assert data["status"] == "ok" and "routing_configured" in data


def test_throttle_returns_problem(settings, monkeypatch):
    from rest_framework.throttling import ScopedRateThrottle
    monkeypatch.setattr(ScopedRateThrottle, "THROTTLE_RATES", {"health": "1/min", "geocode": "1/min",
                                                               "plan": "1/min", "heatmap": "1/min"})
    c = APIClient()
    c.post("/api/v1/plan", body(), format="json")
    resp = c.post("/api/v1/plan", body(), format="json")
    assert resp.status_code == 429
    assert resp.json()["code"] == "RATE_LIMITED" and "Retry-After" in resp


def browser_fetch(req: dict, wind=lambda lat, lon: 5.0) -> dict:
    """What the frontend does after WEATHER_NEEDED: one Open-Meteo `hourly` per point."""
    start = datetime.fromisoformat(req["start_date"]).replace(tzinfo=UTC)
    days = (datetime.fromisoformat(req["end_date"]) - datetime.fromisoformat(req["start_date"])).days + 1
    t = [int(start.timestamp()) + 3600 * h for h in range(24 * days)]
    return {"start_date": req["start_date"], "end_date": req["end_date"], "locations": [
        {"lat": lat, "lon": lon, "hourly": {
            "time": t, "wind_speed_10m": [wind(lat, lon)] * len(t), "wind_gusts_10m": [60.0] * len(t),
            "rain": [0.0] * len(t), "showers": [0.0] * len(t), "snowfall": [0.0] * len(t)}}
        for lat, lon in req["points"]]}


@pytest.fixture
def browser_weather(monkeypatch, settings):
    settings.OPEN_METEO_API_KEY = ""
    settings.WEATHER_SOURCE = "client"
    monkeypatch.setattr(views, "weather_provider", REAL_WEATHER_PROVIDER)


def test_plan_weather_exchange_uses_browser_forecast(browser_weather):
    c = APIClient()
    first = c.post("/api/v1/plan", body(), format="json")
    assert first.status_code == 428
    req = first.json()["weather_request"]
    assert first.json()["code"] == "WEATHER_NEEDED" and req["points"] and req["hourly"].startswith("wind_speed_10m")

    # 50 mph everywhere + 35,000 lb load -> No Travel under the PDF's load rule.
    second = c.post("/api/v1/plan", body(weather=browser_fetch(req, wind=lambda *_: 50.0)), format="json")
    assert second.status_code == 200
    assert second["X-Data-Source"] == "client"
    cps = second.json()["routes"][0]["checkpoints"]
    assert {cp["level_label"] for cp in cps} == {"No Travel"}


def test_out_of_range_browser_values_become_unknown(browser_weather):
    c = APIClient()
    req = c.post("/api/v1/plan", body(), format="json").json()["weather_request"]
    resp = c.post("/api/v1/plan", body(weather=browser_fetch(req, wind=lambda *_: 9999.0)), format="json")
    assert resp.status_code == 200
    assert {cp["level"] for cp in resp.json()["routes"][0]["checkpoints"]} == {None}


def test_partial_browser_weather_asks_again_for_the_rest(browser_weather):
    c = APIClient()
    req = c.post("/api/v1/plan", body(), format="json").json()["weather_request"]
    half = browser_fetch(req)
    half["locations"] = half["locations"][: len(half["locations"]) // 2]
    again = c.post("/api/v1/plan", body(weather=half), format="json")
    assert again.status_code == 428
    assert len(again.json()["weather_request"]["points"]) == len(req["points"]) - len(half["locations"])


def test_heatmap_weather_exchange(browser_weather):
    c = APIClient()
    hm = {"routes": [[[DENVER[1], DENVER[0]], [CHICAGO[1], CHICAGO[0]]]], "load_weight_lb": 20000}
    first = c.post("/api/v1/heatmap", hm, format="json")
    assert first.status_code == 428
    resp = c.post("/api/v1/heatmap", {**hm, "weather": browser_fetch(first.json()["weather_request"])}, format="json")
    assert resp.status_code == 200 and len(resp.json()["hours"]) == 49


def test_paid_key_keeps_server_fetching(settings):
    settings.OPEN_METEO_API_KEY = "test-key"
    assert type(REAL_WEATHER_PROVIDER()).__name__ == "OpenMeteoClient"
