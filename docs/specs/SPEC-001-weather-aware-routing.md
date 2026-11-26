---
id: SPEC-001
title: Weather-aware truck routing (MVP)
status: draft
product: routecast
owner: AmanAgarwal041
date: 2026-11-25
risk: high-impact        # deploy/infra config (Dockerfile, render.yaml, CI) is a forced high-impact path
type: product
adds: {tables: 0, columns: 0, endpoints: 4, agents: 0, screens: 1, flags: 0, abstractions: 3}   # abstractions: RoutingProvider, WeatherProvider (B16 narrow interfaces), problem-details error handler
reuses:
  specs: []
  tables: []
  agents: []
  screens: []
reuses_none_reason: "Greenfield repository (one empty initial commit); nothing exists to reuse. External capabilities are reused instead of built: TomTom routing/geocoding, Open-Meteo weather, MapLibre rendering."
data_budget: {}
schema_changes: []
approvals: []
---

## 1. Problem and target user
A truck driver or dispatcher needs to choose the **safest route** for a specific departure time and load weight. Weather that matters is the weather **when the truck gets there**, not the weather now. Heavier loads are more exposed to high wind. No common tool combines truck routing, time-of-arrival weather and load-aware risk.

## 2. Evidence / current behavior
- **Source:** the Spotter Full Stack assessment (`fs-assessment-spotter.pdf`).
- **Current state:** the repo is empty.
- **Grading weights:**
  - 40%: routes, weather, risk and recommendation logic
  - 40%: UI, map and heatmap smoothness and performance
  - 15%: code quality
  - 5%: docs and walkthrough
- **Assessment guidance:** "Prioritize correctness and clarity over extra features."

## 3. Desired outcome and measurable success
- All acceptance criteria (§7) pass, with the evidence listed in §18.
- Dragging the heatmap slider produces no main-thread task over 50 ms and no network request.
- `/api/v1/plan` responds in under 1 s at p95 with a warm cache, and in 2.5 s or less cold (see §15a).
- A hosted URL serves the app.

## 4. Scope and non-goals
**In scope:**
- Trip form: origin and destination with autocomplete, departure date/time, load weight, and checkpoint interval (10, 25 or 50 mi, or 15, 40 or 80 km in metric).
- Coverage: US, Canada and Australia, with an Imperial/Metric unit toggle (FR-11).
- Up to 3 truck routes.
- ETA-based checkpoint weather.
- Risk classification with load rules.
- Recommendation with a stated reason.
- Map with routes, checkpoints, popups and route cards.
- Corridor heatmap with a 0–48h slider (hour 0 = now), Play animation, and a truck-position marker.
- Docker and Render deploy config, CI, and the README.

**Non-goals:** accounts, saved trips, live re-routing, turn-by-turn navigation, hazmat or dimension restrictions, regions outside the US, Canada and Australia, building a routing engine or weather model.

## 5. User journeys and UX behavior
1. The user lands on a single screen: a side panel on the left and the map on the right. On small screens the panel becomes a bottom sheet (S7).
2. The user types an origin. Suggestions appear after a 250 ms debounce, and keyboard selection works. The same goes for the destination.
3. The user sets departure (defaulting to now, rounded up to the next 15 min, in local time), weight (default 35,000 lb or 16,000 kg) and interval (default 25 mi or 40 km), then presses **Plan route**. A header toggle switches Imperial/Metric. It defaults to Metric when the browser locale is AU, or once an Australian origin is picked and the user hasn't chosen a unit yet. The choice is remembered per browser.
4. While loading, the cards show skeletons. Routes appear first, and the map fits them to the view. The heatmap loads afterwards with its own spinner.
5. **Route options (revised 2026-11-26, owner request; layout revised again the same day to docked, resizable sidebars):** desktop uses a docs-style layout: a resizable trip sidebar on the left, the map in the middle with a Magic UI Dock of map controls (toggle panels, zoom, show all routes, toggle weather layer), and a resizable right sidebar with sections for routes, the 48 h weather timeline and the map key. No floating popups over the map except route chips and the checkpoint popup. The right sidebar lists compact route rows (letter, peak-risk pill, drive time, distance, arrival, risk bar), safest first. Hovering or focusing a row previews that route in the left stats panel; clicking chooses it. Once routes are found the trip form folds to one line, and the left panel shows the focused route's stats: drive time, distance, arrival, number of weather checks, miles per risk level, why it was recommended (or how it compares with the safest), and how the numbers were worked out (strongest wind, heaviest rain and snow with where and when, how often the load raised the level). Original wording: each card shows its name, distance, duration, arrival time, a stacked bar of miles per risk level, and average risk. The recommended card carries a badge and the reason, for example "Fewest severe miles: 0 vs 12.4". A card with No Travel segments shows a warning.
6. **Map:**
   - Each route is drawn as segments coloured by checkpoint risk. The recommended route is drawn on top.
   - Hovering a card highlights its route; hovering a route highlights its card. Selecting a card dims the other routes.
   - Clicking a checkpoint opens a popup: mile marker, ETA in local time, wind and gust (mph), rain (in/hr), snow (in/hr), level, and the drivers ("Wind 38 mph + 42,000 lb → Severe").
7. **Heatmap slider:**
   - The bottom bar shows "Now … +48h" with a local-time label.
   - Dragging, the arrow keys (1h) and PageUp/PageDown (6h) all move it. Play animates 1 hour per ~400 ms.
   - The heatmap updates instantly. A truck marker shows where the truck would be on each route at that hour, but only when that hour falls between departure and arrival.
8. **Errors:** an inline alert with a retry action. Form errors appear next to the field that caused them.

## 6. Functional requirements
- **FR-1 Routing:**
  - Request TomTom `calculateRoute` with `travelMode=truck`, `vehicleWeight` (kg), `vehicleCommercial=true`, `maxAlternatives=2`, `departAt`, `traffic=true` and `instructionsType=coded`.
  - If fewer than 3 distinct routes come back, request routes through a via-point offset perpendicular from the midpoint of the primary route (15% of the straight-line distance), first on one side, then the other, until 3 distinct routes exist (at most 2 extra requests). TomTom returns no alternatives when a waypoint is given, so each extra request yields one candidate. Candidates taking more than 1.5× the fastest time are rejected, then all candidates are de-duplicated.
  - Routes sharing more than 90% of their geometry, sampled every 1 km within 200 m, count as duplicates.
  - Routes are named A, B, C by duration.
- **FR-2 Time model:** build a piecewise-linear function from distance to elapsed time, using the guidance instruction points `(routeOffsetInMeters, travelTimeInSeconds)` plus `(0,0)` and `(length, travelTime)`. Do not assume a uniform speed.
- **FR-3 Checkpoints:**
  - Sample at 0, N, 2N, … miles along the polyline's cumulative haversine distance, and always include the destination.
  - `eta_i = departure + T(d_i)`. These are the routing provider's non-stop ETAs. Rest breaks are not modelled: user decision 2026-11-26, document and don't model. Trips over 8 h carry a note saying so.
  - **Each checkpoint stands for the stretch centred on it:** from half-way to the previous checkpoint to half-way to the next. The first covers from 0 and the last covers to the end. The stretches tile the route exactly, and the destination's weather counts in the miles-per-level totals. *(Revised 2026-11-26. The first version used `[d_i, d_{i+1})`, so the destination owned 0 miles and could make a route's verdict disagree with its risk bar.)*
- **FR-4 Weather:**
  - Request from Open-Meteo: `hourly=wind_speed_10m,wind_gusts_10m,rain,showers,snowfall`, `wind_speed_unit=mph`, `precipitation_unit=inch`, `timezone=GMT`, fetching whole UTC days (`start_date`/`end_date`) that cover all ETAs. Data is cached per location per day (ADR-002).
  - Batch at most 100 coordinates per request and run batches in parallel.
  - **Hour alignment:** Open-Meteo's precipitation values are totals for the *preceding* hour. A checkpoint at ETA `t` uses the precipitation stamped `ceil_hour(t)`, or `t` itself if it falls exactly on the hour. Wind is linearly interpolated between `floor_hour(t)` and `ceil_hour(t)`.
  - `rain_in_hr = rain + showers` and `snow_in_hr = snowfall`, in inches per hour. Open-Meteo's snowfall unit under `precipitation_unit=inch` must be checked against a live response in slice 3. If it is still cm, convert by dividing by 2.54 (ADR-002).
- **FR-5 Risk:** `RiskLevel = LOW(0) | MODERATE(1) | HIGH(2) | SEVERE(3) | NO_TRAVEL(4)`. Each band includes its lower bound:

  | Condition | Moderate | High | Severe | No Travel |
  |---|---|---|---|---|
  | Wind (mph) | ≥ 25 | ≥ 35 | ≥ 45 | ≥ 55 |
  | Rain (in/hr) | ≥ 0.10 | ≥ 0.25 | ≥ 0.50 | > 1.00 |
  | Snow (in/hr) | ≥ 0.5 | ≥ 1.0 | ≥ 2.0 | > 3.0 |

  - Readings are quantized to the precision shown to drivers **before** classifying, rounding halves up: wind to whole mph, rain to 0.01 in/h, snow to 0.1 in/h. A displayed value and its level then always agree with the table. *(Revised 2026-11-26 after live evaluation found a raw 0.496 in/h of snow shown as "0.5" but classified Low.)*
  - The level is `max(wind, rain, snow)`.
  - The load rules then apply: if 45 ≤ wind < 55 and load > 30,000 lb, the level becomes NO_TRAVEL. If 35 ≤ wind < 45 and load > 40,000 lb, the level becomes `max(level, SEVERE)`. Wind ≥ 55 is NO_TRAVEL for any load.
  - The output includes a list of `drivers` strings that explain the level.
- **FR-6 Route summary:**
  - Miles at each level, computed from the FR-3 segments.
  - `avg_risk`: the distance-weighted mean of the level values (0–4).
  - `peak_level`, `distance_mi`, `duration_s`, `arrival_time`, and `has_no_travel`.
- **FR-7 Recommendation:**
  - Sort routes by the tuple `(round(no_travel_mi,1), round(severe_mi,1), round(high_mi,1), round(avg_risk,2), duration_s)`.
  - No Travel miles sort first as a safety guard: a route the rules forbid is never recommended over one they allow.
  - The response includes a `reason` naming the first tuple element that differs between first and second place, with both values.
  - If every route has No Travel segments, recommend the first one anyway, set `warning: "ALL_ROUTES_NO_TRAVEL"`, and suggest delaying departure.
- **FR-8 Heatmap:**
  - Build a grid over the union bounding box of the routes, expanded by 40 km. Choose the spacing so there are at most 150 points (Open-Meteo quota, ADR-002).
  - Keep only points within 40 km of some route; point-to-segment distance is checked against routes downsampled to 2 km.
  - Fetch forecast hours for now (floored to the hour) through +48h, which is 49 hours.
  - Classify each point and hour with FR-5, using the request's load weight.
- **FR-9 Geocoding:** TomTom fuzzy search limited to `countrySet=US,CA,AU` and `limit=8`, returning `{label, lat, lon}`.
- **FR-10 Validation:**
  - Departure must be in `[now − 1h, now + 14 days]`.
  - `load_weight_lb` must be in `[1000, 80000]`.
  - `interval_miles` must be one of `{10, 25, 50}`.
  - Coordinates must be in range, and origin ≠ destination (more than 1 km apart).
  - The heatmap accepts at most 3 routes of at most 2,000 points each.
  - Origin and destination must be in the same supported region: North America (US/CA) or Australia. A cross-ocean pair returns `NO_ROUTE`.
- **FR-11 Units:**
  - The **API contract stays imperial** (lb, mi, mph, in/hr), and the risk rules are evaluated only in the assessment's units. This keeps a single source of truth and keeps the boundary tests exact.
  - Metric is a frontend presentation concern in `shared/units.ts`. Inputs are converted to lb and miles before sending: kg × 2.20462, and km intervals 15/40/80 map to 10/25/50 mi. Displays are converted back: km, km/h, mm/hr, kg.
  - The threshold legend shows both units, for example "≥ 56 km/h (35 mph)".

## 7. Acceptance criteria
- **AC-1:** Given a valid origin, destination, departure and weight, when the user plans, then 2–3 distinct routes are returned and drawn. If fewer than 3 exist, the UI states "Only N distinct truck routes found."
- **AC-2:** Given interval N, then checkpoints sit at multiples of N miles (±0.05 mi) plus the destination. Each ETA equals departure + T(d), with T built from the provider's guidance time marks.
- **AC-3:** Given a checkpoint ETA of 14:20Z, then its precipitation comes from the 15:00Z hourly value, and its wind is interpolated between 14:00Z and 15:00Z.
- **AC-4:** Given any value at a threshold boundary (§6 FR-5), then its level matches the table. Given wind 40 mph at 40,001 lb, the level is Severe; at 40,000 lb it is High. Given wind 50 mph at 30,001 lb, the level is No Travel; at 30,000 lb it is Severe.
- **AC-5:** Given routes that differ only at step k of the ranking, then the route that wins at step k is recommended, and `reason` names step k.
- **AC-6:** Every route, checkpoint (with level and ETA) and route summary is visible on the map or in the cards. The checkpoint popup shows wind, gust, rain, snow, level and drivers.
- **AC-7:** The heatmap shows only corridor points. Moving the slider from 0 to 48 makes no network request, does not re-upload source data, and produces no main-thread task over 50 ms (Chrome trace).
- **AC-8:** When TomTom or Open-Meteo fails or times out, the API returns an RFC 9457 problem with a stable `code` and no upstream text, and the UI shows an error state with retry.
- **AC-9:** The TomTom key never appears in a response, in browser network traffic, in logs or in the repo.
- **AC-10:** Given Metric mode and a load of 18,200 kg, the request sends 40,124 lb (±1). Given wind 40 mph, the popup shows 64 km/h with the same level as in Imperial mode. Given Sydney → Melbourne, 2–3 routes are returned with checkpoints and weather.

## 8. Edge cases and failure behavior
- **Short trip** (shorter than N miles): checkpoints at the origin and destination only.
- **Very long trip** (ETAs beyond the 16-day forecast): already blocked by the 14-day departure cap. If the arrival still exceeds the forecast horizon, checkpoints past it are marked `weather: null` and `level: UNKNOWN`, which is excluded from the averages and flagged in the UI.
- **Partial weather failure** (one batch fails after its retry): fail the whole plan with `WEATHER_UNAVAILABLE`. Silently treating missing weather as Low risk would be unsafe.
- **No route** (for example across an ocean): return `NO_ROUTE` (422).
- **Rate limits:** if TomTom returns 429, surface `RATE_LIMITED`. If our own throttle trips, return 429 `RATE_LIMITED` with a `Retry-After` header.
- **Departure in the past** (up to 1h allowed): the heatmap still starts at now, and the truck marker is shown only within the trip.
- **Antimeridian and polar routes:** out of scope. US, Canada and Australia routes never cross the antimeridian.
- **Render free-tier cold start:** the service sleeps after 15 min idle, and the first request takes about 30–60 s. The frontend is served by the same sleeping service, so the first page load is slow too. The UI shows a "Waking the server…" state when `/api/v1/health` takes more than 3 s, and the README documents it. There is no keep-alive pinging.

## 9. Domain and data impact
Not applicable. Nothing is persisted (schema-change.md default: no schema change). Django runs with no models. The default SQLite setting stays but is unused: there are no migrations and no admin. All entities in BRIEF-001 exist only per request. The weather cache is a Django cache backend (LocMem everywhere; per-worker, which is acceptable for a 30-minute forecast cache) with a 30-minute TTL. It holds only public forecast data.

## 10. API and integration impact
These are new, **read-only, public, internal-to-this-app** endpoints, versioned as `/api/v1` (B4). The OpenAPI schema is generated by `drf-spectacular` and served at `/api/v1/schema/`. Frontend TS types are generated from it with `openapi-typescript`, never hand-written (B3).

| Method | Path | Request | Response |
|---|---|---|---|
| GET | `/api/v1/geocode?q=` | `q`: 3–100 chars | `{results:[{label,lat,lon}]}`, at most 8 results |
| POST | `/api/v1/plan` | `{origin:{lat,lon,label}, destination:{…}, departure_time, load_weight_lb, interval_miles}` | `{routes:[{id,name,geometry:[[lon,lat]…],distance_mi,duration_s,departure_time,arrival_time,summary,checkpoints:[…]}], recommendation:{route_id,reason,decided_by,warning?}, notes:[]}` |
| POST | `/api/v1/heatmap` | `{routes:[[[lon,lat]…]], load_weight_lb}` | `{hours:[iso×49], points:{lon:[],lat:[]}, risk:[[49 ints] per point], wind_mph:[[…]], precip_in_hr:[[…]]}` |
| GET | `/api/v1/health` | none | `{status, routing_configured: bool, cache_backend}` |

- **B5 errors:** RFC 9457 `application/problem+json` with `type, title, status, code, detail?, errors?`. The codes are `VALIDATION_ERROR` (400), `NO_ROUTE` (422), `ROUTING_UNAVAILABLE` (502), `WEATHER_UNAVAILABLE` (502) and `RATE_LIMITED` (429).
- **B6 pagination:** N/A. Geocode is a bounded list of 8 or fewer. The other endpoints return a single computed document, not a list resource.
- **B7 idempotency:** `/plan` and `/heatmap` are POST only to carry a body. They have no side effects, so they are naturally idempotent.
- **External contracts:**
  - TomTom Routing v1 and Search v2: ADR-001.
  - Open-Meteo `/v1/forecast`: ADR-002.
  - Each is behind a narrow provider protocol that exposes only the operations used (B16).

## 11. Security, privacy, authorization, retention, audit
- **Auth:** none, by design. This is a public tool with no user data, so X1–X3 and X10 are N/A.
- **Abuse:** DRF anon throttles per IP: plan 30/h, heatmap 30/h, geocode 120/h. These protect the TomTom quota (2,500 requests/day on the free tier).
- **Secrets (X5):** `TOMTOM_API_KEY` and `DJANGO_SECRET_KEY` come only from the environment. Locally they live in `.env` (gitignored), with `.env.example` holding placeholders; in deployment they are Render environment variables (`sync: false` in `render.yaml`). They are never logged. The upstream URL that contains the key is never logged or returned.
- **Data classes (X9):** there is no customer data. User-entered locations are processed in the request, sent to TomTom and Open-Meteo as needed for the feature, and never stored or logged.
- **Hardening:**
  - Django `SECURE_*` settings when `DEBUG=False`: HSTS, secure cookies, `X-Content-Type-Options`.
  - `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS` come from the environment.
  - The API is same-origin, so CORS is not enabled.
  - DRF uses JSON parsers only, with request size capped at 1 MB.
- **Audit and retention:** N/A. Nothing is stored.

## 12. Observability and operations
- **B14:** each API response carries `X-Data-Source: live|cache|mixed`, saying whether the weather was served from the cache. Each request writes one log line (method, path, source, status, duration_ms) with no query string, body or coordinates.
- **B15:** upstream failures log the exception class and a message clipped to 200 characters, with the key-bearing URL redacted. The response carries only the stable code.
- `/api/v1/health` is used for container health checks.
- Gunicorn access logs are off, so the custom line is the single source and no coordinates leak.

## 13. Accessibility and design system
- **Tokens (S1, S2, S6):** semantic tokens are CSS variables in `frontend/src/styles/tokens.css`. That file is the source of truth for this repo; no external design file exists. It defines `surface`, `content`, `border`, `accent`, and `risk-{low,moderate,high,severe,no-travel,unknown}`, with light and dark themes. The Tailwind theme maps only to these variables. There is no hex in components, and map layer colours are read from the same variables at runtime.
- **Primitives (S3):** Button, Input, SegmentedControl, Slider, Card, Badge, Spinner and Alert live in `components/ui/`.
- **Icons (S4):** `lucide-react` only.
- **Fonts (S5):** the system font stack via the token.
- **Accessibility (S8):**
  - Every input has a label, and the autocomplete uses the ARIA combobox pattern.
  - The slider is a native range input with `aria-valuetext` (the local time).
  - Icon-only buttons have names, and focus is visible.
  - Risk is never shown by colour alone; levels always carry a text label.
  - Full keyboard operation is required for the form, cards and slider. Map panning is mouse/touch only.

## 14. Fit with existing architecture
This is greenfield. The structure follows the principles:
- **Backend (B1, adapted):** `routes/` (thin views) → `services/` (orchestration) → `domain/` (pure logic) + `providers/` (external I/O), with `schemas/` (serializers).
  - **Deliberate deviation from B1/B2:** there is no `repositories/` folder because there is no database. The providers fill the "all data access lives here" role for external APIs.
- **Frontend (F1):** `pages/trip-planner`, `components/{trip-form,route-list,route-map,heatmap,ui}`, `hooks/trip-planner`, `shared/`, `styles/`.
  - **F9:** state lives at page level in `TripPlannerPage`; there is no global store.
  - **F7:** TanStack Query is the single data library.
  - **F3:** files stay at 300 lines or fewer.
  - **F4:** logic lives in `shared/*.ts` with tests.
- **Rules followed:** W1–W14, B1, B3–B5, B7, B10–B16, F1–F10, S1–S8, X2 (server-side validation), X5, X9, T1, T3–T5, T8, T9, P1, P2, P4, P7, P8.
- **Rules N/A:** B2, B6, B8, B9, D*, F11, X1, X3, X4, X6–X8, X10, T6, P3, P5, P6, each with the reason given in the relevant section.
- **Rules deliberately bent:** P2 on cold requests (see §15a).

## 15. Complexity check
- **What it adds:** 4 endpoints, 1 screen, 3 abstractions (two provider protocols and one error handler), no tables, no flags, no background jobs. The unit toggle adds no endpoint and no server code: conversion lives in one frontend module, `shared/units.ts`, and the API stays imperial.
- **What it avoids:**
  - A database and migrations (approach B rejected).
  - A job runner and broker.
  - A global state store.
  - A second map library: deck.gl is rejected in ADR-004.
- **What it consolidates:** one risk classifier is shared by the checkpoints and the heatmap, so the rules are never duplicated in the frontend. The frontend only maps levels to tokens and labels.
- **Dependencies (B11):**
  - Backend: `django`, `djangorestframework`, `drf-spectacular` (B3 contract), `httpx` (timeouts and a parallel-safe client), `gunicorn`, `whitenoise` (single-service static files). Dev: `pytest`, `pytest-django`, `ruff`.
  - Frontend: `react`, `maplibre-gl` + `react-map-gl` (WebGL map with a native heatmap), `@tanstack/react-query` (F7), `tailwindcss`, `lucide-react` (S4), `motion` (needed by the Magic UI components copied into `components/ui/magic/`: NumberTicker, BlurFade, Dock; all respect reduced motion. Their motion-value `style` props are exempt from the S2 lint rule for that folder only). Dev: `openapi-typescript`, `vitest`, `@testing-library/react`, `eslint`, `typescript`.

## 15a. Performance and data budget
- **Latency (P2):**
  - `/plan` with a warm cache is under 1 s at p95.
  - Cold, it makes 1–3 sequential TomTom calls plus parallel Open-Meteo batches. **Measured 2026-11-26:** TomTom alone takes 3.4–4.6 s for Denver→Chicago with alternatives, so a cold plan is about 3–5 s. That misses the 2.5 s target. The time is upstream (our compute is about 0.4 s), and turning off traffic or guidance did not help. Re-plans of the same trip are cached (0.16–1.2 s measured).
  - This is a **deliberate P2 deviation for cold requests**: upstream latency is outside our control, and it is mitigated by parallel batches, de-duplicating checkpoints across routes, and the cache.
- **Heatmap endpoint:** at most 150 points becomes 2 or fewer parallel Open-Meteo batches (each point still counts against the per-location quota, ADR-002). The payload is at most 150 × 49 × 4 small numbers, about 25 KB gzipped (measured: 138 points).
- **First screen (P1):** 2 s or less. The map chunk is code-split; MapLibre loads in parallel with the form.
- **Fetches (P4):**
  - Geocode is debounced at 250 ms and cached by query.
  - The plan is cached by its input tuple.
  - The heatmap is fetched once per plan.
  - The slider makes no fetches.
- **Rendering (AC-7):**
  - Heatmap GeoJSON is uploaded once, with properties `r0…r48`.
  - An hour change calls only `setPaintProperty` for `circle-color` and `circle-opacity` (reading `r<h>`) on the blurred circle field (ADR-004), throttled with requestAnimationFrame. React does not re-render or re-upload the heat source.
  - The truck marker position is precomputed per route as an interpolation over the checkpoint ETAs.
- **Caching (P7):** weather is cached per point, keyed by the coordinate rounded to 0.05° plus the forecast hour, with a 30-minute TTL. Nothing else is cached server-side.
- **Database:** none, so P3, P5 and P6 are N/A.
- **Evidence plan (P8):** request timings from the log line (cold and warm, on 3 trips), and a Chrome Performance trace of a 0→48 slider drag and of Play.

## 15b. Clarifying questions and answers
- **Q1:** Which routing API provides the 3 route options?
  **A1:** TomTom: truck-aware routing that takes `vehicleWeight` and returns up to 5 alternatives, plus geocoding. (User, 2026-11-25.)
- **Q2:** How should the app be hosted?
  **A2:** At first, a single service on Cloudflare. Revised the same day: host on **Render** and don't use Cloudflare for now. Cloudflare Containers needs a paid plan, and free Workers cannot run Django. Result: one Docker image (Django + WhiteNoise serving the SPA) as a Render free web service. (User, 2026-11-25.)
- **Q4:** Which regions are covered, and in which units?
  **A4:** US, Canada and **Australia**, with an Imperial/Metric toggle. The risk rules stay in imperial on the server (FR-11). (User, 2026-11-25.)
- **Q3:** What is the 0–48h heatmap slider measured from?
  **A3:** Hours from now (hour 0 = current time). (User, 2026-11-25.)

- **Q5:** Approve the spec and the proposed defaults (OQ1, OQ3, OQ4)?
  **A5:** "Approve. Start the implementation". UI direction given at the same time: simple glassmorphism, crisp edges, clean, built for drivers who are not tech-savvy. (User, 2026-11-25.) The front-matter `status`/`approvals` fields are left for the human reviewer to set (W2).

- **Q6:** Should mandatory rest breaks (hours of service) be modelled in checkpoint ETAs?
  **A6:** No. Document it and don't model it. ETAs are the routing provider's non-stop times, and trips over 8 h show a note in the app. (User, 2026-11-26.)
- **Q7:** Theme for the redesign?
  **A7:** Light only, with pastel colours. Pastels are used for surfaces and fills, with deep "ink" text colours for contrast (S8). (User, 2026-11-26.)

- **Q8:** Open-Meteo answers 429 on Render's free plan because the outbound IP is shared. How should weather be fetched?
  **A8:** The browser fetches it from Open-Meteo (each visitor's own free quota) and sends it with the request; the server keeps all the rules. `/plan` and `/heatmap` first answer 428 `WEATHER_NEEDED` with what to fetch. See ADR-002 revision. (User, 2026-11-26.)
- **Q9:** Should the ranking treat tiny average-risk differences as a tie?
  **A9:** No. Keep the brief's order exactly. (User, 2026-11-26.)

**Defaults (accepted with A5 unless the reviewer says otherwise):**
- **OQ1:** Classify wind on the sustained 10 m speed. Gusts are displayed but not scored.
- **OQ2:** Resolved by A4.
- **OQ3:** The W2 approver is the repo owner, as the single human reviewer.
- **OQ4:** CI on push runs the backend and frontend unit tests, the type check and lint. The Docker build runs on demand (T8).
- **OQ5:** Resolved by A2 (Render free tier).

## 16. Alternatives considered
- **A. Stateless API, synchronous, cached (chosen).** It needs the fewest moving parts and has no DB, broker or worker. It fits the assessment, which has no history or sharing requirement.
- **B. Persisted plans + background jobs** (Postgres + Celery prefetching heatmaps, B8). This would make the slider able to fetch lazily and allow shareable plan links. The cost is a DB, a broker, a worker, migrations and a data budget, all for features the assessment does not ask for. Rejected under the complexity budget.
- The provider, deployment and heatmap rendering alternatives are covered in ADR-001 through ADR-004.

## 17. Risks, assumptions, open questions, dependencies
- **Risk: TomTom may return fewer than 3 alternatives** on short or sparse corridors. Mitigation: the via-point retry (FR-1). If that still fails, the UI states the count honestly.
- **Risk: free-tier quotas.** TomTom allows 2,500 requests/day; Open-Meteo is fair-use, around 10k requests/day. Mitigation: the throttles, the cache, and batching.
- **Risk: the Render free tier** sleeps when idle (30–60 s cold start) and is small (0.1 CPU, 512 MB). Mitigation: gunicorn with 2 workers, the in-memory LocMem cache, the waking-state UI, and an image that stays portable (ADR-003).
- **Assumption: rain is liquid only** (`rain + showers`), and snow is scored separately, as the table implies. Mixed precipitation can therefore trigger both the rain and the snow rule; the higher level wins.
- **Assumption: half-open bands** as in FR-5. The PDF's ranges touch at shared endpoints (for example 0.10–0.25 and 0.25–0.50), so each lower bound is treated as inclusive. "No Travel" for rain and snow is strictly greater-than, as written.
- **Assumption: a checkpoint's level stands for its whole following segment** (FR-3). This is the stated basis for the "miles at level" figures.
- **Dependencies:** a TomTom API key (a free developer account), and a Render account (free).

## 18. Verification plan
| AC | Evidence |
|---|---|
| AC-1 | `services/plan_service_test.py` with recorded fixtures covering 3 routes, 2 routes + a successful retry, and duplicate removal. A live run of Denver→Chicago and Salt Lake City→Cheyenne, labelled as live (T4). |
| AC-2 | `domain/checkpoints_test.py`: spacing on a synthetic straight line and on an L-shaped polyline. ETA interpolation with non-uniform time marks. Destination always included. |
| AC-3 | `providers/openmeteo_test.py` / `domain/weather_align` tests: the 14:20Z and on-the-hour cases, and wind interpolation. |
| AC-4 | `domain/risk_test.py`, a parametrized boundary table: wind 24.9/25/34.9/35/44.9/45/54.9/55; rain 0.099/0.10/0.249/0.25/0.499/0.50/1.00/1.01; snow 0.49/0.5/0.99/1.0/1.99/2.0/3.0/3.01; load 30,000/30,001/40,000/40,001 crossed with wind 40/50/55. |
| AC-5 | `domain/recommend_test.py`: one case per ranking step, plus a case where every route has No Travel. |
| AC-6 | `vitest` component tests for RouteStats and RouteDrawer (formerly RouteCard), `routeStats` unit tests, plus a manual walkthrough with screenshots in the PR. |
| AC-7 | A Chrome Performance trace of a slider drag 0→48 and of Play, attached to the PR. No requests in the Network panel. A `vitest` check that an hour change calls only `setPaintProperty`. |
| AC-8 | `routes/views_test.py`: a mocked provider raising timeout or HTTP 500 returns a problem+json with the code and no upstream text. A `vitest` test of the hook error state. |
| AC-10 | `shared/units.test.ts` covering the conversions and the interval mapping. A live run of Sydney→Melbourne. |
| AC-9 | A grep of the repo and of the test logs for the key. The browser Network panel shows no request to tomtom.com. |

All results go in `templates/verification-report.md` form, marked passed, failed or not run with evidence (W10).

## 19. Documentation and knowledge updates
- **README:** setup (env vars, the backend and frontend run commands), an architecture diagram, the risk and ranking rules, the assumptions from §17, API limits, deployment, and the test commands.
- **`AGENTS.md` commands:** filled in as each slice lands.
- **Knowledge to propose after merge, only with the user's yes (W6):** the Open-Meteo preceding-hour precipitation alignment, and TomTom's alternatives behaviour and the via-point workaround.
