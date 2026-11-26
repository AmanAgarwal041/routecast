"""Open-Meteo hourly forecast (ADR-002). Implements WeatherProvider.

Quota: the free tier allows 600 calls/min, 5,000/h, 10,000/day per IP, and each location in a
multi-location request counts as a call (observed 2026-11-26: ~6 requests carrying ~500
locations hit the per-minute limit). So the number of *locations* fetched is what we minimise:
- Points are snapped to a 0.05 deg grid (~5 km, about the model resolution); nearby checkpoints
  and routes share one location.
- The cache is per location *per UTC day* (whole days are fetched), so the plan, the heatmap
  and repeat or re-planned trips reuse the same data instead of fetching per time window.
- Locations still missing are fetched in batches of <= BATCH, in parallel.
- An optional OPEN_METEO_API_KEY switches to the paid customer endpoint (higher limits).

Units requested natively: wind mph, precipitation and snowfall inches (verified live
2026-11-25: with precipitation_unit=inch, `snowfall` is reported in inches).
"""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from math import nan

import httpx
from django.core.cache import cache

from ..domain.geo import LatLon
from ..domain.weather import HourlySeries
from .base import UpstreamRateLimited, WeatherUnavailable

log = logging.getLogger("routecast.openmeteo")

FREE_URL = "https://api.open-meteo.com/v1/forecast"
CUSTOMER_URL = "https://customer-api.open-meteo.com/v1/forecast"
BATCH = 100
SNAP = 0.05
HOURLY = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall"
TTL_S = 30 * 60
DayData = tuple[list[int], list[float], list[float], list[float], list[float]]  # epochs, wind, gust, rain, snow


def snap(p: LatLon) -> LatLon:
    return (round(round(p[0] / SNAP) * SNAP, 2), round(round(p[1] / SNAP) * SNAP, 2))


def floor_hour(t: datetime) -> datetime:
    return t.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def ceil_hour(t: datetime) -> datetime:
    f = floor_hour(t)
    return f if f == t.astimezone(UTC) else f + timedelta(hours=1)


def _days(start: datetime, end: datetime) -> list[date]:
    """UTC dates covering every forecast hour needed for [start, end] (incl. the ceil hour)."""
    first, last = floor_hour(start).date(), ceil_hour(end).date()
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def _key(p: LatLon, day: date) -> str:
    return f"om:{p[0]}:{p[1]}:{day:%Y%m%d}"


class OpenMeteoClient:
    def __init__(self, http: httpx.Client, api_key: str = "", max_workers: int = 4):
        self._http = http
        self._key = api_key
        self._url = CUSTOMER_URL if api_key else FREE_URL
        self._workers = max_workers

    def hourly(self, points: list[LatLon], start: datetime, end: datetime
               ) -> tuple[list[HourlySeries], str]:
        days = _days(start, end)
        snapped = [snap(p) for p in points]
        unique = list(dict.fromkeys(snapped))

        found: dict[LatLon, list[DayData]] = {}
        missing: list[LatLon] = []
        for p in unique:
            hits = cache.get_many([_key(p, d) for d in days])
            if len(hits) == len(days):
                found[p] = [hits[_key(p, d)] for d in days]
            else:
                missing.append(p)

        if missing:
            batches = [missing[i:i + BATCH] for i in range(0, len(missing), BATCH)]
            with ThreadPoolExecutor(max_workers=min(self._workers, len(batches))) as pool:
                results = list(pool.map(lambda b: self._fetch(b, days[0], days[-1]), batches))
            for batch, per_point in zip(batches, results, strict=True):
                for p, day_data in zip(batch, per_point, strict=True):
                    found[p] = day_data
                    cache.set_many({_key(p, d): dd for d, dd in zip(days, day_data, strict=True)}, TTL_S)

        source = "cache" if not missing else ("live" if len(missing) == len(unique) else "mixed")
        series = {p: self._join(found[p]) for p in unique}
        return [series[p] for p in snapped], source

    @staticmethod
    def _join(day_data: list[DayData]) -> HourlySeries:
        cols: list[list] = [[], [], [], [], []]
        for dd in day_data:
            for col, values in zip(cols, dd, strict=True):
                col.extend(values)
        return HourlySeries(*cols)

    def _fetch(self, batch: list[LatLon], first: date, last: date) -> list[list[DayData]]:
        params = {
            "latitude": ",".join(f"{p[0]}" for p in batch),
            "longitude": ",".join(f"{p[1]}" for p in batch),
            "hourly": HOURLY,
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "GMT",
            "timeformat": "unixtime",
            "start_date": f"{first:%Y-%m-%d}",
            "end_date": f"{last:%Y-%m-%d}",
        }
        if self._key:
            params["apikey"] = self._key
        last_error = ""
        for _attempt in range(2):  # one retry on transient failure
            try:
                resp = self._http.get(self._url, params=params)
            except httpx.HTTPError as exc:  # message would contain the URL (and key): log class only
                last_error = type(exc).__name__
                continue
            if resp.status_code == 200:
                data = resp.json()
                items = data if isinstance(data, list) else [data]
                if len(items) != len(batch):
                    last_error = "location count mismatch"
                    break
                per_point = [split_days(item["hourly"]) for item in items]
                expected = (last - first).days + 1
                if any(len(days) != expected or len(days[-1][0]) != 24 for days in per_point):
                    last_error = "incomplete days in response"
                    break
                return per_point
            last_error = f"HTTP {resp.status_code}"
            if resp.status_code == 429:
                log.warning("open-meteo rate limited (%d locations requested)", len(batch))
                raise UpstreamRateLimited()  # retrying would only spend more quota
            if resp.status_code < 500:
                break  # a 4xx will not succeed on retry
        log.error("open-meteo fetch failed: %s", last_error)
        raise WeatherUnavailable()


def split_days(h: dict) -> list[DayData]:
    """Columns of one Open-Meteo `hourly` object, split into 24-hour UTC days (the cache unit).
    Used for server fetches and for forecasts the browser fetched and sent back."""
    def col(name: str) -> list[float]:
        # Missing values become NaN -> "unknown" risk, never a silent Low (SPEC-001 §8).
        return [float(v) if v is not None else nan for v in h.get(name, [])]

    epochs = [int(t) for t in h["time"]]
    wind, gust, snow = col("wind_speed_10m"), col("wind_gusts_10m"), col("snowfall")
    rain = [a + b for a, b in zip(col("rain"), col("showers"), strict=True)]
    return [(epochs[i:i + 24], wind[i:i + 24], gust[i:i + 24], rain[i:i + 24], snow[i:i + 24])
            for i in range(0, len(epochs), 24)]
