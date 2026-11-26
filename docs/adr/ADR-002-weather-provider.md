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
**Open-Meteo.** Batching makes the heatmap feasible in a few HTTP requests.

**Correction (2026-11-26, found in live testing):** batching saves HTTP round trips, *not quota*. The free tier (600 calls/min, 5,000/h, 10,000/day per IP) counted each location as a call: about 6 requests carrying about 500 locations hit the per-minute limit. The docs don't state the multi-location rule; this is observed behaviour. Mitigations:
- **Heatmap cap:** at most 150 corridor points (was 400). The blurred field still looks continuous.
- **Cache per location per UTC day:** whole days are fetched. The plan, the heatmap and repeat or re-planned trips reuse the data instead of fetching per time window.
- **Rate limits:** a 429 is surfaced as `RATE_LIMITED` (HTTP 429) and is never retried.
- **Paid tier:** an optional `OPEN_METEO_API_KEY` switches to the paid customer endpoint.
- **Attribution:** "Weather data by Open-Meteo.com" is shown on the map, as CC BY 4.0 requires.

Result: a new long trip costs about 280 location-calls (about 140 checkpoints + about 140 heatmap points). Re-planning the same trip costs nothing until the 30-min TTL expires. Bursts above about 2 new trips/min, or a 10-mile interval on a long trip, can still be rate-limited on the free tier.
- Trade-off: precipitation is the total for the *preceding hour*, so we must align the hour carefully (SPEC-001 FR-4).
- Snowfall units must be verified against a live response when the provider is built. This goes in the slice-3 PR.

## Consequences
- The `WeatherProvider` protocol exposes only `hourly(points, start, end)` (B16).
- A cache keyed by the coordinate rounded to 0.05° plus the UTC day, with a 30-minute TTL (P7).
- One weather source for both checkpoints and the heatmap, so they never disagree.
