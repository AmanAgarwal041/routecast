# RouteCast: weather-aware truck routing

RouteCast helps a truck driver pick the **safest route**. It considers the weather the truck will meet *when it gets there*, the **load weight**, and **travel time**.

The app works like this:
1. You enter the origin, destination, departure time and load.
2. It gets up to 3 truck routes from TomTom.
3. It checks the forecast every 10, 25 or 50 miles at the truck's ETA at each point.
4. It classifies the risk and recommends a route, then shows everything on a map.
5. A corridor weather field with a 0–48 h slider shows how the weather moves.

Coverage is the US, Canada and Australia, with an Imperial/Metric toggle.

- Spec: [`docs/specs/SPEC-001-weather-aware-routing.md`](docs/specs/SPEC-001-weather-aware-routing.md)
- Decisions: [`docs/adr/`](docs/adr)
- Brief: [`docs/product-brief.md`](docs/product-brief.md)

## Run it locally

You need Python 3.12 (`uv` is easiest), Node 22, and a free [TomTom developer key](https://developer.tomtom.com/). Weather comes from Open-Meteo and needs no key; by default the **browser** fetches it (see below).

```bash
cp .env.example .env            # then put your TOMTOM_API_KEY in .env (never commit it)

# backend: http://127.0.0.1:8000
cd backend
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements-dev.txt
.venv/bin/python manage.py runserver 8000

# frontend: http://localhost:5173 (proxies /api to :8000)
cd frontend && npm ci && npm run dev
```

Production-like single origin: run `npm run build` in `frontend/`, then Django serves `frontend/dist` at http://127.0.0.1:8000.

Docker: `docker build -t routecast . && docker run -p 8000:8000 -e DJANGO_SECRET_KEY=… -e TOMTOM_API_KEY=… -e DJANGO_SSL_REDIRECT=false routecast`

### Checks
| What | Command |
|---|---|
| Backend tests (domain, providers, services, API) | `cd backend && .venv/bin/pytest` |
| Backend lint | `cd backend && .venv/bin/ruff check .` |
| Frontend tests / types / lint | `cd frontend && npm test && npm run typecheck && npm run lint` |
| Regenerate API types after a serializer change | `cd frontend && npm run gen:api` |

## How it works

```
Browser (React + MapLibre)                Django / DRF (stateless, no DB)
 TripForm ──POST /api/v1/plan──▶ PlanView ─▶ plan_service
                                         ├─ TomTom truck routing (weight-aware, alternatives, via-point retry)
                                         ├─ checkpoints every N mi + piecewise ETA (guidance time marks)
                                         ├─ weather: 428 WEATHER_NEEDED → browser fetches Open-Meteo → same request + weather
                                         │  (or the server fetches, with a paid key / WEATHER_SOURCE=server)
                                         ├─ risk.classify (wind/rain/snow + load rules)
                                         └─ recommend (no-travel → severe → high → avg risk → time)
 WeatherTimeline ─POST /api/v1/heatmap─▶ heatmap_service: corridor grid ≤150 pts × 49 h, same classifier
 PlaceAutocomplete ─GET /api/v1/geocode─▶ TomTom search (US, CA, AU), cached
```

- **Backend layers:** `routes/` (thin views) → `services/` (orchestration) → `domain/` (pure rules, fully unit-tested), plus `providers/` (external APIs behind narrow interfaces) and `schemas/` (validation and the OpenAPI contract).
- **Frontend:** `pages/` · `components/<feature>/` · `components/ui/` (primitives) · `hooks/` · `shared/` (API client, generated types, map data builders, units, tokens).

### Risk rules (from the brief)
| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Wind | < 25 mph | 25–34 | 35–44 | 45–54 | ≥ 55 |
| Rain | < 0.10 in/h | 0.10–0.25 | 0.25–0.50 | 0.50–1.00 | > 1.00 |
| Snow | < 0.5 in/h | 0.5–1.0 | 1.0–2.0 | 2.0–3.0 | > 3.0 |

- **Load rules:**
  - Wind ≥ 55 mph means No Travel for any load.
  - Wind 45–54 mph with a load over 30,000 lb means No Travel.
  - Wind 35–44 mph with a load over 40,000 lb means at least Severe.
- **Checkpoint level:** the worst of wind, rain and snow, then the load rules on top.
- **Recommendation order:** fewer No-Travel stops and miles, then fewer Severe miles, then fewer High miles, then lower distance-weighted average risk, then shorter time. Miles are compared after rounding to 0.1 so floating-point noise never decides. The card says which step decided.

### Assumptions (also in SPEC-001 §17)
- **Shared range endpoints:** where two ranges share an endpoint (0.25 in/h is both "0.10–0.25" and "0.25–0.50"), the higher band wins. "No Travel" rain and snow is strictly greater than the limit, as written.
- **Wind:** classification uses sustained 10 m wind. Gusts are shown but not scored.
- **Precipitation timing:** Open-Meteo's precipitation is the total for the *preceding* hour. A truck at 14:20 reads the 15:00 value, which is the hour it is driving through. Wind is interpolated between hours.
- **Rain and snow:** rain is `rain + showers`. Snow is `snowfall`, in inches (checked against a live response).
- **Miles per level:** each checkpoint stands for the stretch of road centred on it (half-way to each neighbour), so the miles at each level add up to the route length and the destination's weather counts too.
- **Rounding:** readings are rounded to what the driver sees (whole mph; rain 0.01 in/h; snow 0.1 in/h) *before* classifying, so a shown value never contradicts its level.
- **Non-stop ETAs:** times are TomTom's non-stop driving ETAs, with no rest breaks modelled. Real hours-of-service rules (US: 30 min after 8 h, 10 h off after 11 h) mean later checkpoints are reached later. Trips over 8 h show this note in the app.
- **Missing forecast:** missing or out-of-horizon weather is **Unknown**, never silently counted as Low.
- **Departure window:** departure must be between 1 h ago and 14 days ahead, inside Open-Meteo's 16-day horizon.
- **Units:** the API is always imperial. Metric affects only input and display.

### Heatmap performance
The corridor grid (≤ 150 points × 49 hours) is uploaded to the map **once**, with one property per hour. Moving the slider only changes which property two paint expressions read; there is no data re-upload and no request (ADR-004).

**Measured in Chrome**, 147 slider steps across three full sweeps: **0 long tasks and 0 API requests**. One 56 ms task occurred once, on the first sweep after load.

## Limits and operations
- **TomTom free tier:** 2,500 requests/day. A long truck route takes TomTom about 3–5 s (measured); results are cached for 10 min. The API throttles per IP: plan 60/h, heatmap 60/h (each takes two calls with the weather exchange), geocode 240/h.
- **Who fetches the weather:** the browser, by default (ADR-002 revision). Open-Meteo's free quota is per IP and Render's outbound IP is shared with other apps, so server-side fetches got 429 right after deploying. Now `/plan` and `/heatmap` first answer `428 WEATHER_NEEDED` listing the points and dates; the browser fetches them from Open-Meteo and repeats the request with the data, and the server applies the same rules. Results are identical on both paths (checked live). `WEATHER_SOURCE=server` or a paid `OPEN_METEO_API_KEY` switches to server fetching.
- **Open-Meteo free tier:** 600 calls/min, 5,000/h, 10,000/day per IP (now the visitor's IP), and each location counts as a call.
  - A new long trip uses about 280. Re-planning the same trip (e.g. a different interval) is served from cache.
  - Above about 2 new trips per minute, the API answers 429 "Too many requests".
  - Set `OPEN_METEO_API_KEY` to use the paid tier.
  - Data is CC BY 4.0, credited on the map.
- **Render free tier:** the service sleeps after 15 min idle, so the first request takes about 30–60 s. The UI shows "Starting the server…" while it wakes.
- **Logging:** each API call writes one line with method, path, data source (`X-Data-Source`), status and duration. Query strings, bodies, coordinates and keys are never logged.

## Deploy (Render)
One Docker image serves the API and the built frontend from the same origin (ADR-003). `render.yaml` is a Blueprint for a free Docker web service with health check `/api/v1/health` and auto-deploy off.

1. Push this repo to GitHub (Render deploys from a Git repo).
2. In Render: **New → Blueprint**, pick the repo; Render reads `render.yaml`.
3. When asked, set **`TOMTOM_API_KEY`** (required). `OPEN_METEO_API_KEY` is optional (paid tier). `DJANGO_SECRET_KEY` is generated by Render; `DJANGO_DEBUG` is `false`.
4. Deploy, then check `https://<service>.onrender.com/api/v1/health` returns `"routing_configured": true`.

No other settings are needed: `RENDER_EXTERNAL_HOSTNAME` is added to the allowed hosts automatically, `PORT` comes from Render, HTTPS is enforced (the health check is exempt for Render's probe).

**Verified locally in production mode** (`docker build` then `docker run -e PORT=10000 -e DJANGO_DEBUG=false …`): health 200, HTTP → HTTPS redirect, SPA and deep links served, hashed assets cached for a year, wrong `Host` rejected (400), HSTS / nosniff / `X-Frame-Options: DENY`, live geocode and plan, about 135 MB memory (free plan: 512 MB), API key never in logs.

**Free plan notes:** the service sleeps after about 15 minutes idle; the first visit then takes up to a minute (the app shows a "Starting the server…" note). Weather is fetched by each visitor's browser, so Render's shared outbound IP no longer matters for Open-Meteo's free quota. `OPEN_METEO_API_KEY` is optional; setting it makes the server fetch the weather instead.
