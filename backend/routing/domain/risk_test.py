import pytest

from .risk import RiskLevel as L
from .risk import classify, rain_level, snow_level, wind_level


@pytest.mark.parametrize("mph,expected", [
    (0, L.LOW), (24.9, L.LOW), (25, L.MODERATE), (34.9, L.MODERATE), (35, L.HIGH),
    (44.9, L.HIGH), (45, L.SEVERE), (54.9, L.SEVERE), (55, L.NO_TRAVEL), (80, L.NO_TRAVEL),
])
def test_wind_bands(mph, expected):
    assert wind_level(mph) == expected


@pytest.mark.parametrize("rate,expected", [
    (0, L.LOW), (0.099, L.LOW), (0.10, L.MODERATE), (0.249, L.MODERATE), (0.25, L.HIGH),
    (0.499, L.HIGH), (0.50, L.SEVERE), (1.00, L.SEVERE), (1.01, L.NO_TRAVEL),
])
def test_rain_bands(rate, expected):
    assert rain_level(rate) == expected


@pytest.mark.parametrize("rate,expected", [
    (0, L.LOW), (0.49, L.LOW), (0.5, L.MODERATE), (0.99, L.MODERATE), (1.0, L.HIGH),
    (1.99, L.HIGH), (2.0, L.SEVERE), (3.0, L.SEVERE), (3.01, L.NO_TRAVEL),
])
def test_snow_bands(rate, expected):
    assert snow_level(rate) == expected


def test_worst_condition_wins():
    assert classify(26, 0.3, 0.6, 10_000).level == L.HIGH  # moderate wind, high rain
    assert classify(10, 0.0, 2.5, 10_000).level == L.SEVERE


@pytest.mark.parametrize("wind,load,expected", [
    # 35-44 mph: > 40,000 lb -> Severe
    (40, 40_000, L.HIGH), (40, 40_001, L.SEVERE), (35, 40_001, L.SEVERE), (34.9, 80_000, L.MODERATE),
    # 45-54 mph: > 30,000 lb -> No Travel (and > 40,000 lb too)
    (50, 30_000, L.SEVERE), (50, 30_001, L.NO_TRAVEL), (45, 45_000, L.NO_TRAVEL),
    (54.9, 30_001, L.NO_TRAVEL),
    # >= 55 mph: No Travel for any load
    (55, 1_000, L.NO_TRAVEL), (60, 80_000, L.NO_TRAVEL),
])
def test_load_rules(wind, load, expected):
    assert classify(wind, 0, 0, load).level == expected


def test_load_rule_never_lowers_level():
    # 40 mph + heavy load would be Severe, but No-Travel rain must stay No Travel.
    assert classify(40, 1.5, 0, 45_000).level == L.NO_TRAVEL


def test_drivers_explain_level():
    a = classify(38, 0.0, 0.0, 42_000)
    assert a.level == L.SEVERE
    assert "Wind 38 mph → High" in a.drivers
    assert "Wind 38 mph + 42,000 lb load → Severe" in a.drivers
    assert classify(5, 0, 0, 20_000).drivers == []
