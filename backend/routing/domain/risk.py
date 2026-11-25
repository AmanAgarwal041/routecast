"""Weather risk classification (SPEC-001 FR-5). Pure, table-driven, fully unit-tested.

Units are the assessment's: wind mph, rain and snow in inches per hour, load in lb.
Bands are half-open on the lower bound (the PDF's ranges share endpoints, e.g. 0.10-0.25 and
0.25-0.50, so each shared endpoint belongs to the higher band). "No Travel" for rain/snow is
strictly greater-than, exactly as written ("> 1.00", "> 3.0"); for wind it is ">= 55".
"""

from dataclasses import dataclass, field
from enum import IntEnum


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


LABELS = {
    RiskLevel.LOW: "Low",
    RiskLevel.MODERATE: "Moderate",
    RiskLevel.HIGH: "High",
    RiskLevel.SEVERE: "Severe",
    RiskLevel.NO_TRAVEL: "No Travel",
}

# (inclusive lower bound, level), checked from the most severe down.
WIND_MPH = [(55.0, RiskLevel.NO_TRAVEL), (45.0, RiskLevel.SEVERE), (35.0, RiskLevel.HIGH),
            (25.0, RiskLevel.MODERATE)]
RAIN_IN_HR = [(0.50, RiskLevel.SEVERE), (0.25, RiskLevel.HIGH), (0.10, RiskLevel.MODERATE)]
SNOW_IN_HR = [(2.0, RiskLevel.SEVERE), (1.0, RiskLevel.HIGH), (0.5, RiskLevel.MODERATE)]
RAIN_NO_TRAVEL_ABOVE = 1.00
SNOW_NO_TRAVEL_ABOVE = 3.0

LOAD_NO_TRAVEL_LB = 30_000  # 45-54 mph wind with load > this -> No Travel
LOAD_SEVERE_LB = 40_000  # 35-44 mph wind with load > this -> at least Severe


@dataclass(frozen=True)
class RiskAssessment:
    level: RiskLevel
    drivers: list[str] = field(default_factory=list)


def _band(value: float, table: list[tuple[float, RiskLevel]]) -> RiskLevel:
    for lower, level in table:
        if value >= lower:
            return level
    return RiskLevel.LOW


def wind_level(mph: float) -> RiskLevel:
    return _band(mph, WIND_MPH)


def rain_level(in_hr: float) -> RiskLevel:
    if in_hr > RAIN_NO_TRAVEL_ABOVE:
        return RiskLevel.NO_TRAVEL
    return _band(in_hr, RAIN_IN_HR)


def snow_level(in_hr: float) -> RiskLevel:
    if in_hr > SNOW_NO_TRAVEL_ABOVE:
        return RiskLevel.NO_TRAVEL
    return _band(in_hr, SNOW_IN_HR)


def classify(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> RiskAssessment:
    """Worst of the three weather levels, then the load rules on top.

    `drivers` explains every factor above Low in plain words for the checkpoint popup.
    """
    w, r, s = wind_level(wind_mph), rain_level(rain_in_hr), snow_level(snow_in_hr)
    level = max(w, r, s)
    drivers: list[str] = []
    if w > RiskLevel.LOW:
        drivers.append(f"Wind {wind_mph:.0f} mph → {LABELS[w]}")
    if r > RiskLevel.LOW:
        drivers.append(f"Rain {rain_in_hr:.2f} in/hr → {LABELS[r]}")
    if s > RiskLevel.LOW:
        drivers.append(f"Snow {snow_in_hr:.1f} in/hr → {LABELS[s]}")

    # Load rules (wind >= 55 is already No Travel for any load via the table).
    if 45 <= wind_mph < 55 and load_lb > LOAD_NO_TRAVEL_LB:
        level = RiskLevel.NO_TRAVEL
        drivers.append(f"Wind {wind_mph:.0f} mph + {load_lb:,.0f} lb load → No Travel")
    elif 35 <= wind_mph < 45 and load_lb > LOAD_SEVERE_LB and level < RiskLevel.SEVERE:
        level = RiskLevel.SEVERE
        drivers.append(f"Wind {wind_mph:.0f} mph + {load_lb:,.0f} lb load → Severe")

    return RiskAssessment(level=level, drivers=drivers)
