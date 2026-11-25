from datetime import UTC, datetime

import pytest

from .weather import HourlySeries, sample_at

H14 = int(datetime(2026, 12, 1, 14, tzinfo=UTC).timestamp())
SERIES = HourlySeries(
    epochs=[H14, H14 + 3600, H14 + 7200],
    wind_mph=[10.0, 30.0, 50.0],
    gust_mph=[20.0, 40.0, 60.0],
    rain_in=[0.01, 0.30, 0.05],
    snow_in=[0.0, 0.7, 0.0],
)


def test_precip_comes_from_the_hour_the_truck_is_in():
    s = sample_at(SERIES, datetime(2026, 12, 1, 14, 20, tzinfo=UTC))
    assert s.rain_in_hr == 0.30  # 15:00 value = total for 14:00-15:00
    assert s.snow_in_hr == 0.7


def test_wind_is_interpolated():
    s = sample_at(SERIES, datetime(2026, 12, 1, 14, 15, tzinfo=UTC))
    assert s.wind_mph == pytest.approx(15.0)
    assert s.gust_mph == pytest.approx(25.0)


def test_exactly_on_the_hour():
    s = sample_at(SERIES, datetime(2026, 12, 1, 15, 0, tzinfo=UTC))
    assert s.wind_mph == 30.0
    assert s.rain_in_hr == 0.30


def test_outside_window_is_none():
    assert sample_at(SERIES, datetime(2026, 12, 1, 13, 59, tzinfo=UTC)) is None
    assert sample_at(SERIES, datetime(2026, 12, 1, 16, 1, tzinfo=UTC)) is None


def test_missing_value_is_unknown_not_low():
    nan = float("nan")
    s = HourlySeries([H14, H14 + 3600], [10.0, nan], [1.0, 1.0], [0.0, 0.0], [0.0, 0.0])
    assert sample_at(s, datetime(2026, 12, 1, 14, 30, tzinfo=UTC)) is None
