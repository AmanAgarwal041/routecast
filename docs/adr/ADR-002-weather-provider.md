---
id: ADR-002
title: Weather forecast provider
status: proposed
product: routecast
owner: AmanAgarwal041
updated: 2026-11-25
sources: [SPEC-001]
---
## Context
We need **hourly** wind speed, rain rate and snow rate at arbitrary points for up to about 14 days ahead (checkpoint ETAs), and for a grid of 400 or fewer points over 49 hours (the heatmap). The volume is high, so batching matters.

## Options considered (≥2)
1. **Open-Meteo Forecast API.**
   - No key, free for non-commercial and fair use.
   - Hourly `wind_speed_10m`, `wind_gusts_10m`, `rain`, `showers` and `snowfall`, with native `mph` and `inch` units.
   - **Many coordinates per request.** Forecast up to 16 days.
2. **Tomorrow.io / OpenWeather One Call.**
   - Needs a key and has tight free quotas: 500 calls per day on Tomorrow.io, 1,000 on OpenWeather.
   - **One location per call**, so a 400-point heatmap would use most of a day's quota.
3. **NOAA/NWS API.**
   - Free, but US-only.
   - Gridpoint forecasts need a points→grid lookup per location, and the data is not hourly-rate-friendly for snow.
   - Slow, with many calls.

## Decision and trade-offs
**Open-Meteo.** Batching makes the heatmap feasible: 400 points fit in about 4 requests.
- Trade-off: precipitation is the total for the *preceding hour*, so we must align the hour carefully (SPEC-001 FR-4).
- Snowfall units must be verified against a live response when the provider is built. This goes in the slice-3 PR.

## Consequences
- The `WeatherProvider` protocol exposes only `hourly(points, start, end)` (B16).
- A cache keyed by the coordinate rounded to 0.05° plus the forecast hour, with a 30-minute TTL (P7).
- One weather source for both checkpoints and the heatmap, so they never disagree.
