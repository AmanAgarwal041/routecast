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
  - {name: AC-6 UI shows routes/checkpoints/summaries, status: passed, evidence: "Chrome walkthrough with plan built by real backend code + real Open-Meteo weather on SYNTHETIC route geometry (fetch mock for /plan and /geocode only); RouteCard tests"}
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
