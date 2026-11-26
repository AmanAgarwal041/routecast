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

**Revision (2026-11-26, after the first Render deploy): the browser fetches the forecast.**
On Render's free plan, the first plan after deploying failed with Open-Meteo 429 (`rate limited (50 locations requested)`), although the same request worked locally. Open-Meteo's free quota is per IP and Render's outbound IPs are shared with other tenants, so the quota is used up by traffic that isn't ours. Options considered (owner chose the first):
1. **Browser fetches, server classifies (chosen).** Each visitor uses their own IP's free quota; no key, no cost.
2. Paid `OPEN_METEO_API_KEY`: no code change, monthly cost. Still supported: setting the key switches back to server fetching.
3. Server first, browser fallback on 429: two paths to maintain and test.
4. Another provider with a per-key free quota: their free tiers forecast about 3 days, too short for the 14-day departure window.

How it works (`providers/supplied.py`, `shared/api/browserWeather.ts`):
- `/plan` and `/heatmap` without weather answer **428 `WEATHER_NEEDED`** with `weather_request`: the snapped points, UTC start/end dates and hourly fields still needed.
- The browser fetches exactly that from Open-Meteo, with the same parameters the server used (mph, inch, GMT, unixtime, batches of ≤100), and repeats the request with `weather` (the raw `hourly` objects).
- The server parses it with the same `split_days` code as its own fetch, then runs the unchanged pipeline. Verified on a live Denver→Chicago trip (115 points): checkpoint levels and weather, summaries and the recommendation are identical on both paths.
- The TomTom routes from the first call are reused from the route cache (one gunicorn worker so the in-memory cache is shared). Each plan or heatmap now costs two API calls, so their rate limits doubled to 60/h.
- Trust: supplied data only affects the requester's own result, is range-checked (out-of-range or missing → Unknown, never Low), and never enters the shared cache.
- `WEATHER_SOURCE=server` (or a paid key) restores server-side fetching.

## Consequences
- The `WeatherProvider` protocol exposes only `hourly(points, start, end)` (B16).
- A cache keyed by the coordinate rounded to 0.05° plus the UTC day, with a 30-minute TTL (P7).
- One weather source for both checkpoints and the heatmap, so they never disagree.
