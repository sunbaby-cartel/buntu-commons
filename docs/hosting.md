# Hosting guidance — checked 2026-12-07

## Current deployed configuration — 7 December 2026

The frontend and request-driven API are deployed to separate Vercel projects. One Render **Free** Docker web service runs Rust and the standalone Node outbox worker; Supabase remains the database. Public production lifecycle verification passed, including two authenticated realtime clients. The free instance can sleep; this is not an always-on hosting guarantee. Use the [deployment runbook](../DEPLOYMENT.md) for the exact current settings, URLs and operating limits. The architecture guidance below provides context rather than a separate deployment receipt.


## Recommended capstone topology

| Component                          | Suggested placement                                      | Current evidence                                                           |
| ---------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------- |
| React/Vite frontend                | Vercel static project                                    | Frontend build/configuration; hosted URL not yet verified                  |
| NestJS API + durable outbox worker | Single persistent process on a VM/container host         | Running locally against Supabase; no remote host provisioned               |
| Rust/Axum WebSocket service        | One persistent service, preferably near the API/database | Real two-client hosted-data invalidations verified locally                 |
| PostgreSQL                         | Existing Supabase project                                | Real connection, verified TLS, additive migration, seed and smoke verified |

This keeps the already-tested Rust fan-out/outbox topology intact. On a VM a reverse proxy can expose HTTPS REST and WSS while the current services stay loopback-bound. A separate container deployment needs externally reachable bind/port configuration and packaging of the public CA; those deployment changes have not been accepted or verified here.

## Vercel feasibility

**Yes for the frontend.** The root `vercel.json` selects Vite, installs the frontend/tools, builds `apps/web/dist` and provides SPA navigation fallback. Use the repository root as the Vercel project root. Configure public VITE_API_BASE_URL (including `/api/v1`) and VITE_WS_URL (the complete `wss://.../ws` endpoint) at build time. These must be real deployed services; example URLs are not deployment evidence.

**NestJS is supported on Vercel Functions.** However, the current in-process outbox loop and connection lifecycles need a deliberate serverless/worker design. Current Vercel documentation also supports WebSockets on Fluid Compute and continuous background workers through Daemons. Therefore, the old blanket statement “Vercel cannot host WebSockets/background workers” is not accurate. Function connection duration, reconnection, shared state across instances and the existing Rust/Axum executable still require adaptation/validation; this repository does not claim an all-Vercel Rust deployment.

Official sources: [NestJS](https://vercel.com/docs/frameworks/backend/nestjs), [WebSockets](https://vercel.com/docs/functions/websockets), [background workers](https://vercel.com/docs/background-workers). Production deployment remains unverified.

## Supabase configuration

Use the appropriate connection mode: direct for persistent IPv6/native maintenance sessions; session pooler when an IPv4-only persistent host needs it; transaction pooling for short-lived/serverless workloads with compatible driver settings. The provided session endpoint on port 5432 was actually verified. Keep DATABASE_URL, JWT_SECRET and INTERNAL_SERVICE_SECRET server-side, never in VITE_ variables or frontend code. Align WEB_ORIGIN and Rust origin checks with the actual HTTPS frontend.

Official sources: [connection methods and TLS](https://supabase.com/docs/guides/database/connecting-to-postgres), [Prisma](https://supabase.com/docs/guides/database/prisma), [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement).

Frontend/API/WSS production URLs remain unconfigured and unverified. README deployment slots remain explicitly unverified rather than inventing live links.
