"""Open-Meteo hourly forecast (ADR-002). Implements WeatherProvider.

- Many coordinates per request (<= BATCH), batches fetched in parallel.
- Points are snapped to a 0.05 deg grid (~5 km, about the model resolution) so nearby
  checkpoints across routes share one fetch and one cache entry (P4, P7).
- Units requested natively: wind mph, precipitation and snowfall inches (verified live
  2026-11-25: with precipitation_unit=inch, `snowfall` is reported in inches).
"""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from math import nan

import httpx
from django.core.cache import cache

from ..domain.geo import LatLon
from ..domain.weather import HourlySeries
from .base import WeatherUnavailable

log = logging.getLogger("routecast.openmeteo")

URL = "https://api.open-meteo.com/v1/forecast"
BATCH = 100
SNAP = 0.05
HOURLY = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall"
TTL_S = 30 * 60


def snap(p: LatLon) -> LatLon:
    return (round(round(p[0] / SNAP) * SNAP, 2), round(round(p[1] / SNAP) * SNAP, 2))


def floor_hour(t: datetime) -> datetime:
    return t.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def ceil_hour(t: datetime) -> datetime:
    f = floor_hour(t)
    return f if f == t.astimezone(UTC) else f + timedelta(hours=1)


class OpenMeteoClient:
    def __init__(self, http: httpx.Client, max_workers: int = 4):
        self._http = http
        self._workers = max_workers

    def hourly(self, points: list[LatLon], start: datetime, end: datetime
               ) -> tuple[list[HourlySeries], str]:
        start_h, end_h = floor_hour(start), ceil_hour(end)
        window = f"{start_h:%Y%m%d%H}-{end_h:%Y%m%d%H}"
        snapped = [snap(p) for p in points]
        unique = list(dict.fromkeys(snapped))

        found: dict[LatLon, HourlySeries] = {}
        missing: list[LatLon] = []
        for p in unique:
            hit = cache.get(f"om:{p[0]}:{p[1]}:{window}")
            if hit is None:
                missing.append(p)
            else:
                found[p] = hit

        if missing:
            batches = [missing[i:i + BATCH] for i in range(0, len(missing), BATCH)]
            with ThreadPoolExecutor(max_workers=min(self._workers, len(batches))) as pool:
                results = list(pool.map(lambda b: self._fetch(b, start_h, end_h), batches))
            for batch, series_list in zip(batches, results, strict=True):
                for p, s in zip(batch, series_list, strict=True):
                    found[p] = s
                    cache.set(f"om:{p[0]}:{p[1]}:{window}", s, TTL_S)

        source = "cache" if not missing else ("live" if len(missing) == len(unique) else "mixed")
        return [found[p] for p in snapped], source

    def _fetch(self, batch: list[LatLon], start_h: datetime, end_h: datetime) -> list[HourlySeries]:
        params = {
            "latitude": ",".join(f"{p[0]}" for p in batch),
            "longitude": ",".join(f"{p[1]}" for p in batch),
            "hourly": HOURLY,
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "GMT",
            "timeformat": "unixtime",
            "start_hour": f"{start_h:%Y-%m-%dT%H:%M}",
            "end_hour": f"{end_h:%Y-%m-%dT%H:%M}",
        }
        last_error = ""
        for _attempt in range(2):  # one retry on transient failure
            try:
                resp = self._http.get(URL, params=params)
            except httpx.HTTPError as exc:
                last_error = type(exc).__name__
                continue
            if resp.status_code == 200:
                data = resp.json()
                items = data if isinstance(data, list) else [data]
                if len(items) != len(batch):
                    last_error = "location count mismatch"
                    break
                return [self._parse(item["hourly"]) for item in items]
            last_error = f"HTTP {resp.status_code}"
            if resp.status_code < 500:
                break  # a 4xx will not succeed on retry
        log.error("open-meteo fetch failed: %s", last_error)
        raise WeatherUnavailable()

    @staticmethod
    def _parse(h: dict) -> HourlySeries:
        def col(name: str) -> list[float]:
            # Missing values become NaN -> "unknown" risk, never a silent Low (SPEC-001 §8).
            return [float(v) if v is not None else nan for v in h.get(name, [])]

        rain = [a + b for a, b in zip(col("rain"), col("showers"), strict=True)]
        return HourlySeries(
            epochs=[int(t) for t in h["time"]],
            wind_mph=col("wind_speed_10m"),
            gust_mph=col("wind_gusts_10m"),
            rain_in=rain,
            snow_in=col("snowfall"),
        )
