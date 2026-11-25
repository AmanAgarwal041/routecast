from datetime import UTC, datetime, timedelta
from math import isnan

import httpx
import pytest
from django.core.cache import cache

from .base import WeatherUnavailable
from .fixtures.synthetic import openmeteo_item
from .openmeteo import BATCH, OpenMeteoClient, ceil_hour, floor_hour, snap

START = datetime(2026, 12, 1, 14, 20, tzinfo=UTC)
END = START + timedelta(hours=3)


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()


def epochs():
    s = int(floor_hour(START).timestamp())
    return [s + 3600 * i for i in range(5)]


def make(handler):
    return OpenMeteoClient(httpx.Client(transport=httpx.MockTransport(handler)))


def counting_handler(calls, **weather):
    def handler(req):
        calls.append(req)
        n = len(req.url.params["latitude"].split(","))
        return httpx.Response(200, json=[openmeteo_item(epochs(), **weather) for _ in range(n)])
    return handler


def test_hour_window_and_units():
    calls = []
    make(counting_handler(calls)).hourly([(40.0, -100.0)], START, END)
    p = calls[0].url.params
    assert p["start_hour"] == "2026-12-01T14:00"
    assert p["end_hour"] == "2026-12-01T18:00"
    assert (p["wind_speed_unit"], p["precipitation_unit"]) == ("mph", "inch")


def test_rain_includes_showers_and_order_is_preserved():
    calls = []
    pts = [(40.0, -100.0), (41.0, -101.0)]
    series, source = make(counting_handler(calls, rain=0.1, showers=0.05)).hourly(pts, START, END)
    assert len(series) == 2 and source == "live"
    assert series[0].rain_in[0] == pytest.approx(0.15)


def test_snapping_dedupes_and_cache_serves_second_call():
    calls = []
    om = make(counting_handler(calls))
    pts = [(40.001, -100.001), (40.002, -100.0), (45.0, -110.0)]
    om.hourly(pts, START, END)
    assert len(calls[0].url.params["latitude"].split(",")) == 2  # two snap to one cell
    _, source = om.hourly(pts, START, END)
    assert source == "cache" and len(calls) == 1
    _, source = om.hourly(pts + [(30.0, -90.0)], START, END)
    assert source == "mixed"


def test_batches_split_at_limit():
    calls = []
    pts = [(30 + i * 0.1, -100.0) for i in range(BATCH + 5)]
    series, _ = make(counting_handler(calls)).hourly(pts, START, END)
    assert len(calls) == 2 and len(series) == BATCH + 5


def test_retry_once_then_succeed():
    calls = []

    def handler(req):
        calls.append(1)
        if len(calls) == 1:
            return httpx.Response(502)
        return httpx.Response(200, json=[openmeteo_item(epochs())])

    make(handler).hourly([(40.0, -100.0)], START, END)
    assert len(calls) == 2


def test_failure_raises_weather_unavailable():
    with pytest.raises(WeatherUnavailable):
        make(lambda req: httpx.Response(500, text="boom")).hourly([(40.0, -100.0)], START, END)


def test_null_values_become_nan():
    item = openmeteo_item(epochs())
    item["hourly"]["wind_speed_10m"][2] = None
    series, _ = make(lambda req: httpx.Response(200, json=item)).hourly([(40.0, -100.0)], START, END)
    assert isnan(series[0].wind_mph[2])


def test_helpers():
    assert snap((40.024, -100.026)) == (40.0, -100.05)
    assert ceil_hour(datetime(2026, 1, 1, 5, 0, tzinfo=UTC)).hour == 5
    assert ceil_hour(datetime(2026, 1, 1, 5, 1, tzinfo=UTC)).hour == 6
