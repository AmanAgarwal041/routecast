---
id: BRIEF-001
title: RouteCast: weather-aware truck routing
product: routecast
status: draft
owner: AmanAgarwal041
updated: 2026-11-25
sources: [fs-assessment-spotter.pdf, SPEC-001, ADR-001, ADR-002, ADR-003, ADR-004]
---
## Users and job to be done
A **truck driver or dispatcher** planning one trip. They need to choose the safest route for a given departure time and load weight, balancing weather risk against travel time. Today they look up a route and check the weather separately, with no notion of *when* the truck will be at each point.

## Core workflow (3-5 steps)
1. Enter the origin and destination (autocomplete), the departure date/time, the load weight (lb), and a checkpoint interval (10, 25 or 50 mi).
2. The app returns up to 3 truck routes. Each has weather checkpoints sampled at the truck's ETA, a risk level per checkpoint, and a per-route summary.
3. The app recommends one route and says which rule decided it.
4. The user inspects the routes, checkpoints and the 0–48h corridor weather heatmap on the map, then picks a route.

## MVP scope
- 3 route options from a truck-aware routing API. If the provider returns fewer, the app says so.
- Checkpoints every 10, 25 or 50 miles. Weather is taken at each checkpoint's ETA.
- Risk classification per the assessment's wind/rain/snow thresholds and load rules.
- Recommendation order: fewest Severe miles, then fewest High miles, then lowest average risk, then shortest time.
- A map showing all routes, checkpoints, risk levels, ETAs and route summaries.
- A corridor weather heatmap with a 0–48h slider (hour 0 = now).
- Coverage: US, Canada and Australia, with an Imperial/Metric toggle. Risk rules are evaluated in the assessment's imperial units; metric affects only input and display.
- Hosted as a single service on Render, plus the README and a walkthrough.

## Non-goals
- User accounts, saved trips, trip history.
- Live re-routing during a trip and turn-by-turn navigation.
- Hazmat, height and width truck restrictions beyond what the routing API applies from weight.
- Regions outside the US, Canada and Australia.
- Building a routing engine or weather model.

## Predecessor evidence and what must be preserved
None. This is a greenfield product. There is no compliance, audit, tenancy or retention obligation because no user data is stored.

## Build vs reuse
Routing, geocoding and weather all come from third-party APIs, which the assessment explicitly allows: TomTom (ADR-001) and Open-Meteo (ADR-002). Map rendering uses MapLibre with open vector tiles. Nothing in-house exists to reuse.

## Domain entities
**None are persisted.** All of the following are computed per request and live only in the response:
- `Route`: geometry, distance, duration and time marks.
- `Checkpoint`: position, offset, ETA, weather, risk level and drivers.
- `RouteSummary`: miles per level, average risk, peak level.
- `Recommendation`: the chosen route and the reason.
- `HeatmapGrid`: points × 49 hours of risk, wind and precipitation.

Upstream weather responses are cached with a 30-minute TTL. That is a cache, not an entity.

## Integrations and contracts
- **TomTom Routing API v1** (`calculateRoute`, truck mode) and **TomTom Search API v2** (fuzzy search). Server-side only; the key is never sent to the browser.
- **Open-Meteo Forecast API.** Hourly data, no key.
- **Own API:** `/api/v1/*`, described by OpenAPI (SPEC-001 §10).

## Security and tenancy model
- Public app with no login and no tenants.
- The only secret is the TomTom key, held server-side in an env var (locally `.env`, on Render an environment variable).
- Per-IP throttling protects the API quota.
- Inputs are validated on the server.

## Migration / compatibility
Not applicable (first release).

## Success metric (90 days) and approvals
For the assessment, success means all acceptance criteria in SPEC-001 pass, the slider runs smoothly (no long tasks while dragging), and the hosted URL works.

Approver: the repo owner, as the single human reviewer (W2). Pending.
