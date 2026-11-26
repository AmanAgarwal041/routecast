---
spec: SPEC-001
base_commit: 45488e6
head_commit: (this commit)
checks:
  - {name: backend-unit-and-view-tests, status: passed, evidence: "cd backend && pytest -> 115 passed (synthetic fixtures, mocked providers; T4: not live acceptance)"}
  - {name: backend-lint, status: passed, evidence: "ruff check . -> All checks passed"}
  - {name: frontend-tests, status: passed, evidence: "npm test -> 16 passed"}
  - {name: frontend-typecheck-lint-build, status: passed, evidence: "tsc -b, eslint src, vite build all clean"}
  - {name: AC-1 three routes live, status: passed, evidence: "LIVE 2026-11-26 with TomTom key: Denver->Chicago 3 routes (1005/1179/1331 mi), Sydney->Melbourne 3 routes (544/612/644 mi); recommendation decided_by=duration (all Low today)"}
  - {name: AC-2/AC-3/AC-4/AC-5 rules, status: passed, evidence: "domain/*_test.py boundary, load, spacing, ETA, hour-alignment and per-step ranking tests"}
  - {name: AC-3 live weather units, status: passed, evidence: "live Open-Meteo call 2026-11-25: precipitation_unit=inch returns snowfall in inch"}
  - {name: AC-6 UI shows routes/checkpoints/summaries, status: passed, evidence: "Chrome walkthrough with plan built by real backend code + real Open-Meteo weather on SYNTHETIC route geometry (fetch mock for /plan and /geocode only); RouteStats/RouteDrawer tests"}
  - {name: AC-7 slider performance, status: passed, evidence: "Chrome: 3 sweeps x 49 hours -> 0 long tasks, 0 API requests; first-ever sweep had one 56 ms task. Window ran at 30 fps baseline; each hour change completed within one frame"}
  - {name: AC-8 stable error codes, status: passed, evidence: "views_test upstream failure cases; manual: no key -> 502 ROUTING_UNAVAILABLE, log has cause, body has none"}
  - {name: AC-9 key never exposed, status: passed, evidence: "tomtom_test asserts key absent from logs/exceptions; httpx logger at WARNING; key only server-side"}
  - {name: AC-10 units, status: passed, evidence: "units.test.ts, tripDraft.test.ts; AU accepted by views_test; live AU heatmap 200 in container"}
  - {name: docker-image, status: passed, evidence: "docker build + run: SPA 200, immutable assets, /api/v1/health 200, live heatmap 1.4 s"}
  - {name: P2 plan latency, status: failed, reason: "cold /plan 3.1-4.9 s (TomTom truck routing alone 3.4-4.6 s; our compute ~0.4 s). Mitigated: TomTom results cached 10 min -> re-plan 0.16-1.2 s. Cold target 2.5 s not met; upstream-bound"}
  - {name: weather quota, status: passed, evidence: "live: free tier 429 found and fixed - day-level cache shared by plan/heatmap, heatmap <=150 pts (138 measured), 429 -> RATE_LIMITED without retry; bursts >~2 new trips/min can still be limited (documented)"}
  - {name: deploy-to-render, status: not-applicable, reason: "not requested in this task (W4)"}
---
Notes
- The UI walkthrough used synthetic route lines because no TomTom key was available. Route shapes on the map were therefore not real roads; weather, risk, ranking, heatmap and rendering were real.
- Phone layout was checked in a 390 px iframe (the automated browser window could not be resized).
- 2026-11-26: TomTom key added, live routing verified. Found and fixed the Open-Meteo per-location quota issue (ADR-002 correction).

## Live evaluation, 2026-11-26 (independent re-implementation of the PDF rules vs API output)
Script: re-derives every rule from the brief without importing app code. Run against live TomTom + Open-Meteo for
Denver→Chicago (42,000 lb) and Sydney→Melbourne (40,000 lb) at 25 mi.

Checks:
- checkpoint spacing; checkpoints on the drawn line
- ETAs: monotonic, start at departure, end at arrival
- every checkpoint level vs the PDF table + load rules
- miles-per-level sum vs distance
- recommendation vs an independent ranking
- spot weather vs raw Open-Meteo at the unsnapped point, with independent hour alignment
- heatmap points within 40 km of a route, and every heatmap cell re-classified

| Run | Checks | Issues | Notes |
|---|---|---|---|
| Before fixes | 273 | 1 | 4/6,762 heatmap cells: snow 0.496 shown as "0.5" but classified Low. Also seen (not a check failure): Moderate destination checkpoint owned 0 mi, so the verdict said "Some weather" while the bar was 100% Low |
| After fixes | 270 | 0 | quantize-before-classify; centred checkpoint stretches |

Other findings:
- **ETAs are non-stop.** Denver→Chicago runs 14.2 h straight. A6 decided: document, don't model; a note shows on trips over 8 h.
- **Snapping to 0.05°** moves a sample up to ~3.5 km. The worst spot-check difference was 1.8 mph of wind.
- **Average-risk reason** used to print "average risk 0.00 vs 0.01"; it now states moderate miles in words.

## Requirements coverage (fs-assessment-spotter.pdf)
| Requirement | Status | Where |
|---|---|---|
| Inputs: origin & destination, departure date/time, load weight | Done | `TripForm`, `PlaceAutocomplete` (TomTom search US/CA/AU), `DepartureField` |
| 3 route options from a routing API | Done (2–3 when fewer exist, stated in UI) | `providers/tomtom.py` truck mode + weight, `plan_service.find_routes` via-point retry |
| Weather every 10/25/50 mi at the truck's ETA at each checkpoint | Done | `domain/checkpoints.py` (piecewise ETA from guidance), `domain/weather.py` (hour alignment) |
| Risk from the provided thresholds + load rules | Done | `domain/risk.py`, verified on 270 live checks |
| Recommend best route: Severe miles → High miles → avg risk → time | Done (plus No-Travel guard first) | `domain/recommend.py`, reason names the deciding step |
| Show all routes, checkpoints, risk levels, ETAs, route summaries **on a map** | Done | risk-coloured segments, checkpoint dots + popups (ETA, readings, level, why), route summary chips on the map, route drawer + stats panel |
| Weather heatmap along the corridor with 0–48 h slider | Done | `corridor.py` + `heatmap_service.py`; slider swaps paint expression only (0 long tasks, 0 requests per sweep) |
| React + Django | Done | `frontend/`, `backend/` |
| GitHub repo | Pending | no remote configured |
| Hosted app | Pending (config ready) | `Dockerfile`, `render.yaml`; deploy not requested |
| 5–10 min Loom walkthrough | Owner's task | n/a |

## UI revision, 2026-11-26 (owner request: side drawer, smaller pills, stats panel)
- Route cards replaced by a collapsible right drawer of compact rows; the trip form folds to one line after a plan; hover/focus on a row updates the left stats panel (animated with Magic UI NumberTicker; BlurFade on entry; both honour reduced motion).
- New dependency `motion` (B11, recorded in SPEC-001 §15). Map controls moved to bottom-right so the folded drawer does not collide with them.
- Checks run: vitest 21/21 passed (new: `routeStats.test.ts`, `RouteStats.test.tsx`), `tsc` clean, `eslint` clean, `vite build` ok.
- Manual: Chrome at 1048×819 with live data, Denver→Chicago (hover B updates stats to 16 h 18 min / 1,168 mi / "Comparing"; drawer folds to letter strip) and Sydney→Melbourne. Phone layout (drawer rows inline in the bottom sheet) was not checked in a browser this round.

## Layout revision, 2026-11-26 (owner request: docs-style sidebars with resize handles)
- Desktop: docked left trip sidebar and right routes sidebar (sections: Routes, Weather over the next 48 h, Map key), each with a drag/keyboard resize handle (role=separator, arrows ±16 px, Home/End, double-click resets; width remembered per browser). Map controls moved into a Magic UI Dock; floating legend/timeline/drawer popups removed. Route rows use Magic UI MagicCard.
- The map re-frames the routes after a plan arrives and whenever a sidebar opens or closes.
- Checks run: vitest 23/23 passed (new `ResizableSidebar.test.tsx`; drawer test replaced by `RouteOptions`), `tsc` clean, `eslint` clean, build ok.
- Manual (Chrome, 1048×819, live data, Denver→Chicago): hover Route B updated the stats; both handles dragged (right panel clamped at 280 px min); dock "Show all routes" and "Hide trip panel" worked. Phone layout not checked in a browser.

## Compact restyle, 2026-11-26 (owner request: compact inputs, square corners, floating brand, risk key at the bottom)
- References browsed: assistant-ui.com (grouped composer-style inputs), posthog.com (raised buttons with a solid lip that presses down). Corners set to 0 through the radius tokens; dots and the truck marker stay round.
- From/To are one grouped box with the swap button inside; Load and the interval share a row; inputs 36 px, labels 12 px. Sidebar headers removed; the brand and units switch float top-right over the map; the weather-risk key is a strip under the dock at the bottom of the map.
- Checks run: vitest 23/23 passed, `tsc` clean, `eslint` clean, build ok. Manual: Chrome 1048×819 with live Denver→Chicago data. Phone layout not checked in a browser.
- Observation (live data, not changed): B was recommended over A although A is 2.4 h faster, because A's average risk (16.2 Moderate mi over 1,004 mi = 0.016, shown 0.02) is above B's (0.0075) — step 3 of the PDF order comes before time. Behaves as specified.

## Palette and controls, 2026-11-26 (owner request)
- Ranking kept exactly as in the brief (owner decision; no tie tolerance on average risk).
- Colours: "Rubber Duck" pastel palette (#FCFDAF #FDF8E1 #F8DFC1 #EEC18E #F9ED85 #FCEFB4) on warm paper, dark ink text; the risk scale keeps its own colours. Hover/selected state is diagonal hatching with corner brackets (`.mark`/`.markable` in index.css) instead of a highlighted border. MagicCard removed.
- Units moved into the trip panel as a shadcn-style switch (`ui/Switch.tsx`, role=switch); the floating badge is brand only. Fixed: metric interval labels ("15 km") wrapped onto two lines; the badge's "Metric" label overflowed.
- Checks run: vitest 23/23 passed, `tsc` clean, `eslint` clean, build ok. Manual: Chrome 1048×819, live Sydney→Melbourne in metric (hover preview, selection marks, switch). Phone layout not checked in a browser.

## Render readiness, 2026-11-26 (owner: "make it ready to be deployed to render"; not deployed, W4)
- Production image built and run locally as Render runs it (`PORT=10000`, `DJANGO_DEBUG=false`, generated secret, `RENDER_EXTERNAL_HOSTNAME`, proxy `X-Forwarded-Proto: https`):
  health 200 (also over plain HTTP for the probe); HTTP → 301 HTTPS; SPA and deep links 200; hashed assets `max-age=315360000, immutable`; wrong Host → 400; HSTS, nosniff, `X-Frame-Options: DENY` (new, on HTML too); live geocode 200 and plan 200 (6.9 s cold, TomTom-bound); without a key `/plan` → 502 `ROUTING_UNAVAILABLE` and health `routing_configured: false`; memory about 133 MB; runs as non-root `app`; API key count in logs: 0.
- `manage.py check --deploy`: 4 warnings accepted: W003 (no CSRF middleware: no sessions, cookies or forms; JSON API only), W005/W021 (HSTS subdomains/preload: `onrender.com` subdomains are not ours), W009 (only with the dummy key used for the check; Render generates the real one).
- Fixed: plain `pytest` failed without `DJANGO_DEBUG=true` in the shell; tests now use `config/settings_test.py`. Backend 119 passed, ruff clean.
- Blocker for deploying: no Git remote; Render deploys from a GitHub/GitLab repo.

## Browser weather exchange, 2026-11-26 (after the first Render deploy hit Open-Meteo 429)
- Cause: Open-Meteo's free quota is per IP; Render's outbound IP is shared, so it was exhausted by other tenants (`rate limited (50 locations requested)` on the first plan; the same request worked locally).
- Fix (owner choice): the browser fetches the forecast; `/plan` and `/heatmap` answer 428 `WEATHER_NEEDED` first. ADR-002 revised; SPEC-001 Q8.
- Checks run: backend pytest 128 passed (new: `supplied_test.py`, view tests for the 428→200 exchange, partial data, out-of-range values, heatmap, paid-key path), ruff clean; frontend vitest 30 passed (new: `browserWeather.test.ts`), tsc and eslint clean, build ok; OpenAPI regenerated.
- Live parity (Denver→Chicago, 42,000 lb, 25 mi, 115 points): server-fetched vs browser-supplied → checkpoint levels and readings, summaries and recommendation identical.
- Chrome, local: `/plan` 428 → 200, `/heatmap` 428 → 200, four Open-Meteo GETs from the browser, all 200.
- Not yet verified on Render: needs a redeploy.
