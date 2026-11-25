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
The app needs a hosted URL, ideally a single service. The user first asked for Cloudflare, then chose **Render, not Cloudflare for now** (SPEC-001 A2). On Cloudflare:
- Containers require the Workers Paid plan.
- Free Workers allow only 10 ms of CPU per request, and Python Workers do not support Django.

## Options considered (≥2)
1. **Single Docker image on a Render free web service.**
   - gunicorn + Django, with WhiteNoise serving the built React SPA. One origin, so no CORS.
   - Configured by `render.yaml`; secrets are env vars.
   - Free tier: sleeps after 15 min idle, with a cold start of about 30–60 s, on 0.1 CPU and 512 MB.
2. **Cloudflare Pages (SPA) + Pages Function proxy to Render.**
   - The SPA stays awake on Cloudflare's edge, but the API still sleeps.
   - Two deploys. Rejected by the user for now.
3. **Cloudflare Containers.** A true single service on Cloudflare, but needs the $5/month plan. Rejected.

## Decision and trade-offs
**Option 1.** It is the smallest setup: one image, one deploy, one URL.
- Trade-off: cold starts on the free tier. These are mitigated by a "Waking the server…" UI state and documented in the README.
- The image is platform-neutral (it listens on `$PORT` and is configured only by env), so option 2 or 3 can be added later without code changes.

## Consequences
- Adds a `Dockerfile` and `render.yaml`. Both are forced high-impact paths.
- gunicorn runs 2 workers to fit in 512 MB. The cache is LocMem, per worker.
- The health check is `/api/v1/health`.
- Deploying happens **only when the user explicitly asks** (W4).
