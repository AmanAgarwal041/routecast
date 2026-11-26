"""Picking the right forecast hour for a moment in time (SPEC-001 FR-4, AC-3).

Open-Meteo hourly precipitation stamped T is the total for the *preceding* hour (T-1h, T].
A truck at 14:20 is inside the hour that ends at 15:00, so precipitation is read from the
15:00 value (or from T itself when the ETA falls exactly on the hour). Wind is an
instantaneous value, so it is linearly interpolated between the surrounding hours.
"""

from bisect import bisect_left
from dataclasses import dataclass
from datetime import datetime
from math import floor, isnan


@dataclass(frozen=True)
class HourlySeries:
    """One location's hourly forecast. `epochs` are UTC seconds on the hour, ascending."""

    epochs: list[int]
    wind_mph: list[float]
    gust_mph: list[float]
    rain_in: list[float]  # rain + showers, inches during the preceding hour
    snow_in: list[float]  # snowfall depth, inches during the preceding hour


@dataclass(frozen=True)
class WeatherSample:
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float


def _half_up(x: float, digits: int) -> float:
    """Round half up (Python's round() is banker's rounding: round(44.5) == 44)."""
    m = 10 ** digits
    return floor(x * m + 0.5 + 1e-9) / m


def quantize(s: WeatherSample) -> WeatherSample:
    """Values at the precision shown to drivers; risk is classified on exactly these values,
    so a displayed reading and its level can never contradict the table (e.g. a raw 0.496
    in/h of snow is shown as 0.5 and must classify as Moderate, not Low)."""
    return WeatherSample(
        wind_mph=_half_up(s.wind_mph, 0),
        gust_mph=_half_up(s.gust_mph, 0),
        rain_in_hr=_half_up(s.rain_in_hr, 2),
        snow_in_hr=_half_up(s.snow_in_hr, 1),
    )


def sample_at(series: HourlySeries, when: datetime) -> WeatherSample | None:
    """Weather the truck meets at `when`, or None when outside the forecast window."""
    t = when.timestamp()
    ep = series.epochs
    if not ep or t < ep[0] or t > ep[-1]:
        return None
    hi = bisect_left(ep, t)  # first hour stamp >= t  (= ceil hour, or t itself)
    if ep[hi] == t:
        lo = hi
        frac = 0.0
    else:
        lo = hi - 1
        frac = (t - ep[lo]) / (ep[hi] - ep[lo])

    def lerp(values: list[float]) -> float:
        return values[lo] + (values[hi] - values[lo]) * frac

    sample = WeatherSample(
        wind_mph=lerp(series.wind_mph),
        gust_mph=lerp(series.gust_mph),
        rain_in_hr=series.rain_in[hi],
        snow_in_hr=series.snow_in[hi],
    )
    # Gusts are display-only; a gap in the scored values means "unknown", never "Low".
    if any(isnan(v) for v in (sample.wind_mph, sample.rain_in_hr, sample.snow_in_hr)):
        return None
    return quantize(sample)
