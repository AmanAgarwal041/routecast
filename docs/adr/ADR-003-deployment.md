---
id: ADR-003
title: Deployment target
status: proposed
product: routecast
owner: AmanAgarwal041
updated: 2026-11-25
sources: [SPEC-001]
---
## Context
The app needs a hosted URL. The user asked for **a single service hosted on Cloudflare** (SPEC-001 Q2). Django is a WSGI Python app; Cloudflare Workers' native Python runtime (Pyodide) does not run Django with `httpx` and threads reliably.

## Options considered (≥2)
1. **Cloudflare Containers.**
   - One Docker image: gunicorn plus Django, with WhiteNoise serving the built React SPA.
   - A small Worker plus a Durable Object binding routes requests to the container.
   - One origin, so no CORS. Secrets go through `wrangler secret`.
   - Requires the Workers Paid plan.
2. **Cloudflare Pages (SPA) + Render or Fly (Django API).**
   - Two deploys, and either CORS or a Pages proxy rule.
   - Not a "single service".
3. **Single image on Render or Fly.**
   - Simplest, but not on Cloudflare as the user asked.

## Decision and trade-offs
**Option 1.** It meets the request exactly.
- Trade-off: a newer platform and a paid plan (SPEC-001 OQ5).
- The image is deliberately platform-neutral (it listens on `$PORT`, defaulting to 8000, and is configured only by env), so option 3 stays a zero-code fallback.

## Consequences
- Adds `Dockerfile`, `cloudflare/wrangler.toml` and `cloudflare/worker.ts`. These are forced high-impact paths.
- Deploying happens **only when the user explicitly asks** (W4).
- The health check is `/api/v1/health`.
