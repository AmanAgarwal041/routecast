# RouteCast: agent instructions

This repo follows the shared rules in `~/binaries/agentic-engineering-rules` (`AGENTS.md`, `framework/lifecycle.md`, `principles/*`). Read them first. This file is the **repo profile** and adds in-repo conventions on top.

## Product
RouteCast is a weather-aware truck routing web app. It takes an origin, a destination, a departure time and a load weight, and returns 3 routes. Each route has weather checkpoints, a risk level per checkpoint and a recommendation, all shown on a map with a 0–48h corridor heatmap.
- Brief: `docs/product-brief.md`
- Spec: `docs/specs/SPEC-001-weather-aware-routing.md`
- Decisions: `docs/adr/`

## Stack
- **Backend:** Python 3.12, Django 5 + Django REST Framework, `httpx`, `drf-spectacular`. **No database models.** The service is stateless (SPEC-001 approach A).
- **Frontend:** Vite, React 18, TypeScript, `react-map-gl/maplibre`, TanStack Query, Tailwind (semantic tokens only).
- **External APIs:**
  - TomTom: truck routing and geocoding. The key goes in the `TOMTOM_API_KEY` env var.
  - Open-Meteo: weather. No key.
- **Deploy:** one Docker image (gunicorn + WhiteNoise serving the SPA) on Render (free web service). The image is platform-neutral and configured only by env (ADR-003).

## Layout
```
backend/config/          Django settings and urls
backend/routing/         routes/ (views) · schemas/ (serializers) · services/ · domain/ (pure logic) · providers/ (external APIs)
frontend/src/            pages/ · components/<feature>/ · components/ui/ · hooks/<feature>/ · shared/ · styles/
docs/                    product-brief.md · specs/ · adr/
```

## Commands
- Backend: `cd backend && .venv/bin/pytest` (uses `config.settings_test`) · `.venv/bin/ruff check .` · run `DJANGO_DEBUG=true .venv/bin/python manage.py runserver 8000`
- Frontend: `cd frontend && npm test` · `npm run typecheck` · `npm run lint` · `npm run dev` (proxies /api to :8000)
- API contract: after changing `backend/routing/schemas/*`, run `cd frontend && npm run gen:api` and commit `openapi.yaml` + `src/shared/api/schema.d.ts` (CI diffs them, B3)
- Image: `docker build -t routecast .`

## Conventions and off-limits
- **Branches:** `docs/*`, `feat/spec-001-*`, `fix/*`. Never commit or push directly to `main`.
- **Rules:**
  - SPEC-001 was approved by the repo owner in chat on 2026-11-25. New features need their own spec (W1). Agents never edit `status` or `approvals` fields (W2).
  - Unit tests are co-located as `*_test.py` / `*.test.ts(x)` (T1).
  - Fixtures are recorded and sanitized (T4, T5).
  - No secrets in code, fixtures or logs (X5). Use `.env` locally (gitignored) and Render environment variables in deploy.
  - Merge and deploy happen only when explicitly asked in the task (W4).
- **Forced high-impact paths:** `Dockerfile`, `render.yaml`, `.github/workflows/**`, `backend/config/settings*.py`, `.env*`.
