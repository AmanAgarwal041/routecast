---
id: ADR-001
title: Routing and geocoding provider
status: proposed
product: routecast
owner: AmanAgarwal041
updated: 2026-11-25
sources: [SPEC-001]
---
## Context
We need **3 route options** that are realistic for a **truck** carrying a given weight. Geocoding for autocomplete is also needed. The assessment allows third-party APIs. The key must stay server-side (X5).

## Options considered (≥2)
1. **TomTom Routing v1 + Search v2.**
   - `travelMode=truck` with `vehicleWeight` and `vehicleCommercial`, and `maxAlternatives` up to 5.
   - Guidance instructions carry `routeOffsetInMeters` and `travelTimeInSeconds`, which give an accurate distance→time function.
   - Same key covers fuzzy-search geocoding.
   - Free tier is 2,500 requests/day.
2. **HERE Routing v8.**
   - Truck mode with weight, plus alternatives.
   - Free tier is larger, but signup and credentials (OAuth or API key per app) are heavier.
   - Roughly the same capability.
3. **OSRM public demo / openrouteservice.**
   - No key or a free key.
   - OSRM is car-only and often returns fewer than 3 alternatives.
   - ORS `driving-hgv` supports alternatives only for routes under 100 km.
   - Fails "3 options" on long hauls.

## Decision and trade-offs
**TomTom** (chosen by the user in triage, SPEC-001 Q1).
- It is truck-aware, takes weight, gives reliable alternatives and timing data, and needs one key for both routing and geocoding.
- Trade-off: a vendor quota. This is mitigated with throttling and by de-duplicating requests.

## Consequences
- The `RoutingProvider` and `GeocodingProvider` protocols expose only `calculate_routes` and `search` (B16). A different vendor can be swapped in behind them.
- When fewer than 3 alternatives come back, there is a via-point retry (SPEC-001 FR-1).
- The key lives in `TOMTOM_API_KEY` and is never sent to the browser.
