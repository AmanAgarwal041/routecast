from datetime import UTC, date, datetime, timedelta
from math import isnan

import pytest
from django.core.cache import cache

from .base import WeatherNeeded
from .supplied import SuppliedWeather

P = (39.75, -105.0)
T0 = datetime(2026, 12, 1, 10, tzinfo=UTC)


def payload(days=1, wind=10.0, **over):
    start = datetime(2026, 12, 1, tzinfo=UTC)
    n = 24 * days
    hourly = {"time": [int(start.timestamp()) + 3600 * h for h in range(n)], "wind_speed_10m": [wind] * n,
              "wind_gusts_10m": [wind + 5] * n, "rain": [0.0] * n, "showers": [0.0] * n, "snowfall": [0.0] * n}
    hourly.update(over)
    return {"start_date": date(2026, 12, 1), "end_date": date(2026, 12, days),
            "locations": [{"lat": 39.7512, "lon": -104.9993, "hourly": hourly}]}  # snaps onto P


def test_no_data_asks_for_snapped_points_and_utc_days():
    with pytest.raises(WeatherNeeded) as e:
        SuppliedWeather(None).hourly([P, (39.7512, -104.9993)], T0, T0 + timedelta(hours=20))
    assert e.value.points == [P]  # both snap to the same location
    assert (e.value.start_date, e.value.end_date) == ("2026-12-01", "2026-12-02")


def test_returns_series_for_covered_days_and_asks_for_missing_ones():
    series, source = SuppliedWeather(payload()).hourly([P], T0, T0 + timedelta(hours=5))
    assert source == "client" and series[0].wind_mph[0] == 10.0 and len(series[0].epochs) == 24
    with pytest.raises(WeatherNeeded):
        SuppliedWeather(payload()).hourly([P], T0, T0 + timedelta(hours=20))  # needs Dec 2 too


def test_out_of_range_and_ragged_values_become_unknown():
    s, _ = SuppliedWeather(payload(wind=900.0, rain=[0.1] * 5)).hourly([P], T0, T0)
    assert isnan(s[0].wind_mph[0]) and isnan(s[0].rain_in[0])


def test_never_writes_the_shared_cache():
    cache.clear()
    SuppliedWeather(payload()).hourly([P], T0, T0)
    assert cache.get("om:39.75:-105.0:20261201") is None
