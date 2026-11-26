"""Corridor weather heatmap for now .. now+48h (SPEC-001 FR-8, ADR-004).

Uses the same hour alignment (`sample_at`) and the same classifier (`classify`) as the
checkpoints, so the heatmap and the route colours can never disagree.
Payload is columnar: one row per grid point, 49 values per row.
"""

from datetime import UTC, datetime, timedelta

from ..domain.corridor import corridor_grid_with_spacing
from ..domain.geo import LatLon
from ..domain.risk import classify
from ..domain.weather import sample_at
from ..providers.base import WeatherProvider
from ..providers.openmeteo import floor_hour

HOURS = 49  # 0..48 inclusive
# Each grid point costs one Open-Meteo call (free tier: 600/min), so the corridor is sampled at
# <= 150 points (~30-40 km apart on long trips); the client blurs them into a continuous field.
MAX_POINTS = 150
UNKNOWN = -1


def build_heatmap(routes: list[list[LatLon]], load_lb: float, weather: WeatherProvider,
                  now: datetime | None = None) -> tuple[dict, str]:
    grid, spacing_km = corridor_grid_with_spacing(routes, max_points=MAX_POINTS)
    start = floor_hour(now or datetime.now(UTC))
    hours = [start + timedelta(hours=h) for h in range(HOURS)]
    if not grid:
        return {"hours": [], "spacing_km": 0.0, "lat": [], "lon": [], "risk": [], "wind_mph": [],
                "rain_in_hr": [], "snow_in_hr": []}, "live"

    series, source = weather.hourly(grid, hours[0], hours[-1])
    risk, wind, rain, snow = [], [], [], []
    for s in series:
        r_row, w_row, rn_row, sn_row = [], [], [], []
        for t in hours:
            sample = sample_at(s, t)
            if sample is None:
                r_row.append(UNKNOWN)
                w_row.append(None)
                rn_row.append(None)
                sn_row.append(None)
                continue
            r_row.append(int(classify(sample.wind_mph, sample.rain_in_hr, sample.snow_in_hr,
                                      load_lb).level))
            w_row.append(sample.wind_mph)  # quantized: same values the level was computed from
            rn_row.append(sample.rain_in_hr)
            sn_row.append(sample.snow_in_hr)
        risk.append(r_row)
        wind.append(w_row)
        rain.append(rn_row)
        snow.append(sn_row)

    return {
        "hours": [t.isoformat().replace("+00:00", "Z") for t in hours],
        "spacing_km": spacing_km,
        "lat": [p[0] for p in grid],
        "lon": [p[1] for p in grid],
        "risk": risk,
        "wind_mph": wind,
        "rain_in_hr": rain,
        "snow_in_hr": snow,
    }, source
