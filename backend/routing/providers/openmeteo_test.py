import logging
from datetime import UTC, date, datetime, timedelta
from math import isnan

import httpx
import pytest
from django.core.cache import cache

from .base import UpstreamRateLimited, WeatherUnavailable
from .fixtures.synthetic import openmeteo_item
from .openmeteo import BATCH, CUSTOMER_URL, OpenMeteoClient, ceil_hour, snap

START = datetime(2026, 12, 1, 14, 20, tzinfo=UTC)
END = START + timedelta(hours=3)


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()


def day_epochs(first: date, last: date) -> list[int]:
    """Hourly epochs for whole UTC days, as Open-Meteo returns for start_date..end_date."""
    s = int(datetime(first.year, first.month, first.day, tzinfo=UTC).timestamp())
    n = ((last - first).days + 1) * 24
    return [s + 3600 * i for i in range(n)]


def make(handler, api_key=""):
    return OpenMeteoClient(httpx.Client(transport=httpx.MockTransport(handler)), api_key)


def counting_handler(calls, **weather):
    def handler(req):
        calls.append(req)
        p = req.url.params
        n = len(p["latitude"].split(","))
        ep = day_epochs(date.fromisoformat(p["start_date"]), date.fromisoformat(p["end_date"]))
        return httpx.Response(200, json=[openmeteo_item(ep, **weather) for _ in range(n)])
    return handler


def test_fetches_whole_utc_days_in_native_units():
    calls = []
    series, _ = make(counting_handler(calls)).hourly([(40.0, -100.0)], START, END)
    p = calls[0].url.params
    assert (p["start_date"], p["end_date"]) == ("2026-12-01", "2026-12-01")
    assert (p["wind_speed_unit"], p["precipitation_unit"]) == ("mph", "inch")
    assert len(series[0].epochs) == 24


def test_trip_crossing_midnight_fetches_both_days():
    calls = []
    s, _ = make(counting_handler(calls)).hourly(
        [(40.0, -100.0)], datetime(2026, 12, 1, 22, 30, tzinfo=UTC), datetime(2026, 12, 2, 1, 10, tzinfo=UTC))
    assert (calls[0].url.params["start_date"], calls[0].url.params["end_date"]) == ("2026-12-01", "2026-12-02")
    assert len(s[0].epochs) == 48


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


def test_day_cache_is_shared_across_time_windows():
    """Regression (quota): plan and heatmap ask for different windows on the same day."""
    calls = []
    om = make(counting_handler(calls))
    om.hourly([(40.0, -100.0)], START, END)
    _, source = om.hourly([(40.0, -100.0)], datetime(2026, 12, 1, 3, tzinfo=UTC), datetime(2026, 12, 1, 9, tzinfo=UTC))
    assert source == "cache" and len(calls) == 1


def test_batches_split_at_limit():
    calls = []
    pts = [(30 + i * 0.1, -100.0) for i in range(BATCH + 5)]
    series, _ = make(counting_handler(calls)).hourly(pts, START, END)
    assert len(calls) == 2 and len(series) == BATCH + 5


def test_retry_once_then_succeed():
    calls = []
    ok = counting_handler([])

    def handler(req):
        calls.append(1)
        return httpx.Response(502) if len(calls) == 1 else ok(req)

    make(handler).hourly([(40.0, -100.0)], START, END)
    assert len(calls) == 2


def test_rate_limit_is_not_retried_and_maps_to_rate_limited():
    calls = []

    def handler(req):
        calls.append(1)
        return httpx.Response(429, json={"error": True, "reason": "Minutely API request limit exceeded."})

    with pytest.raises(UpstreamRateLimited):
        make(handler).hourly([(40.0, -100.0)], START, END)
    assert len(calls) == 1


def test_failure_and_incomplete_response_raise_weather_unavailable():
    with pytest.raises(WeatherUnavailable):
        make(lambda req: httpx.Response(500, text="boom")).hourly([(40.0, -100.0)], START, END)
    short = openmeteo_item(day_epochs(date(2026, 12, 1), date(2026, 12, 1))[:20])
    with pytest.raises(WeatherUnavailable):
        make(lambda req: httpx.Response(200, json=short)).hourly([(40.0, -100.0)], START, END)


def test_null_values_become_nan():
    item = openmeteo_item(day_epochs(date(2026, 12, 1), date(2026, 12, 1)))
    item["hourly"]["wind_speed_10m"][2] = None
    series, _ = make(lambda req: httpx.Response(200, json=item)).hourly([(40.0, -100.0)], START, END)
    assert isnan(series[0].wind_mph[2])


def test_paid_key_uses_customer_endpoint_and_is_never_logged(caplog):
    seen = []

    def handler(req):
        seen.append(req)
        raise httpx.ConnectTimeout("timed out", request=req)

    caplog.set_level(logging.INFO)
    with pytest.raises(WeatherUnavailable):
        make(handler, api_key="om-secret-key").hourly([(40.0, -100.0)], START, END)
    assert str(seen[0].url).startswith(CUSTOMER_URL)
    assert seen[0].url.params["apikey"] == "om-secret-key"
    assert "om-secret-key" not in caplog.text


def test_helpers():
    assert snap((40.024, -100.026)) == (40.0, -100.05)
    assert ceil_hour(datetime(2026, 1, 1, 5, 0, tzinfo=UTC)).hour == 5
    assert ceil_hour(datetime(2026, 1, 1, 5, 1, tzinfo=UTC)).hour == 6
