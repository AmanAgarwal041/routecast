"""Forecasts fetched by the browser and sent with the request (ADR-002, revised 2026-11-26).

Why: Open-Meteo's free quota is per IP, and on Render's free plan the outbound IP is shared
with other tenants, so server-side fetches hit 429 regardless of our own traffic. The browser
fetches from Open-Meteo instead (each visitor's own quota); the server keeps every rule.

Exchange: the first request carries no weather; `hourly()` raises WeatherNeeded listing the
snapped points and UTC dates. The client fetches exactly those (same parameters as
OpenMeteoClient) and repeats the request with `weather`. Parsing reuses `split_days`, so both
paths produce identical series.

Trust: the data only affects the requester's own result, and is never written to the shared
cache (another visitor cannot poison it). Values are range-checked; anything missing or out of
range becomes NaN, i.e. "unknown" risk, never a silent Low.
"""

from datetime import date, datetime
from math import isfinite, nan

from ..domain.geo import LatLon
from ..domain.weather import HourlySeries
from .base import WeatherNeeded
from .openmeteo import DayData, _days, snap, split_days

# Generous physical limits per hour (mph, inches); beyond them the value is treated as missing.
LIMITS = {"wind_speed_10m": 250.0, "wind_gusts_10m": 300.0, "rain": 20.0, "showers": 20.0, "snowfall": 30.0}


def _clean(hourly: dict) -> dict:
    out = {"time": hourly["time"]}
    for name, limit in LIMITS.items():
        out[name] = [v if v is not None and isfinite(v) and 0 <= v <= limit else nan
                     for v in hourly.get(name, [])]
        if len(out[name]) != len(out["time"]):
            out[name] = [nan] * len(out["time"])
    return out


class SuppliedWeather:
    """WeatherProvider backed by forecasts the client sent (possibly none yet)."""

    def __init__(self, payload: dict | None):
        self._days: dict[tuple[LatLon, date], DayData] = {}
        if not payload:
            return
        first: date = payload["start_date"]
        for loc in payload["locations"]:
            p = snap((loc["lat"], loc["lon"]))
            per_day = split_days(_clean(loc["hourly"]))
            for i, dd in enumerate(per_day):
                if len(dd[0]) == 24:
                    self._days[(p, date.fromordinal(first.toordinal() + i))] = dd

    def hourly(self, points: list[LatLon], start: datetime, end: datetime
               ) -> tuple[list[HourlySeries], str]:
        days = _days(start, end)
        snapped = [snap(p) for p in points]
        unique = list(dict.fromkeys(snapped))
        missing = [p for p in unique if any((p, d) not in self._days for d in days)]
        if missing:
            raise WeatherNeeded(missing, f"{days[0]:%Y-%m-%d}", f"{days[-1]:%Y-%m-%d}")
        series = {}
        for p in unique:
            cols: list[list] = [[], [], [], [], []]
            for d in days:
                for col, values in zip(cols, self._days[(p, d)], strict=True):
                    col.extend(values)
            series[p] = HourlySeries(*cols)
        return [series[p] for p in snapped], "client"

