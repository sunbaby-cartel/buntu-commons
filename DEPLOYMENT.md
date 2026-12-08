# Deployment runbook

## Deployed topology

- **client / `apps/web`:** React/Vite on the `buntu-commons-web` Vercel project — https://buntu-commons-web.vercel.app.
- **api / `apps/api`:** NestJS on the separate `buntu-commons-api` Vercel project — https://buntu-commons-api.vercel.app/api/v1.
- **realtime / `apps/realtime`:** Rust/Axum and the standalone Node outbox worker share one Render Free Docker web service — https://buntu-commons-realtime.onrender.com.
- **database:** the existing Supabase PostgreSQL database, verified TLS and the additive runtime migration. No database reset or replacement was performed.

The rubric's `api/` and `client/` are `apps/api/` and `apps/web/` in this monorepo. Current source is on `main`, following the completed merge of PR #8. The initial production deployment used `Kennedy/Realtime-and-live-board-lead`; the favicon frontend update is published from `main`. The initial Render service remains manually deployed with Auto-Deploy Off.

## Frontend deployment steps

1. Create a Vercel project with Vite, repository-root build context and Node 26.
2. Use the root `vercel.json`. Install root and web packages with their independent lockfiles; build with `npm run build:web`; publish `apps/web/dist`. SPA rewrites support direct navigation to client routes.
3. Configure production `VITE_API_BASE_URL=https://buntu-commons-api.vercel.app/api/v1` and `VITE_WS_URL=wss://buntu-commons-realtime.onrender.com/ws`. These are public addresses, not credentials.
4. Run `vercel pull --yes --environment production`, `vercel build --prod` and `vercel deploy --prebuilt --prod --yes` against the linked frontend project.
5. Read back the deployed page and verify the browser/API boundary. The production document returned HTTP 200; the API CORS origin matches this exact frontend domain.

## API deployment steps

1. Create the separate Vercel NestJS project, root directory `apps/api`, Node 26, install `npm ci --include=dev`, build `npm run build`.
2. Set encrypted production `DATABASE_URL`, `JWT_SECRET`, `INTERNAL_SERVICE_SECRET`, `OUTBOX_DISABLED=true`, and `WEB_ORIGIN=https://buntu-commons-web.vercel.app`. Transfer private values securely; never commit or publish them.
3. Use `apps/api/vercel.json` and native NestJS entrypoint detection. The API uses standard asynchronous `bootstrap()` invocation rather than awaiting module-level server startup.
4. Build the linked source with `vercel build --prod --local-config apps/api/vercel.json`; deploy with `vercel deploy --prebuilt --prod --yes --local-config apps/api/vercel.json`.
5. Verify both `/api/v1/health/live` and `/api/v1/health/ready`. Readiness queries the actual Supabase database. Confirm `/api/v1/resources` returns 401 without login.
6. Redeploy after environment changes. Environment edits alone do not change an existing deployed function's configuration.

The public Supabase CA is bundled relative to the API package, including in the Vercel function artifact. Certificate verification remains enabled. Vercel database pools are bounded to avoid excessive connections. No migration or seed command runs automatically during a deployment.

## Render deployment steps

1. Create **one Web Service**, using the public shared Git repository and branch `Kennedy/Realtime-and-live-board-lead`, Docker runtime, repository root context and `./Dockerfile.render`.
2. Select **Free compute**. Paid compute requested payment-card details despite available promotional credit, so no card was supplied and no paid instance was activated. Set Auto-Deploy Off and health check `/health/live`.
3. Configure private `DATABASE_URL` and `INTERNAL_SERVICE_SECRET` matching the API. Configure public service settings:

   ```dotenv
   PORT=10000
   REALTIME_HOST=0.0.0.0
   REALTIME_URL=http://127.0.0.1:10000
   API_INTERNAL_URL=https://buntu-commons-api.vercel.app/api/v1
   WEB_ORIGIN=https://buntu-commons-web.vercel.app
   ```

4. Deploy the Docker service. `scripts/render-start.mjs` supervises Rust plus `apps/api/dist/events/worker-main.js`. If either exits unexpectedly, the sibling is stopped and the service fails rather than silently losing delivery.
5. Confirm Render reports Live and the public health endpoint returns 200. Validate ticket authentication and actual outbox fan-out with the production e2e suite.
6. Run only one active outbox consumer for this demonstration. The local development stack was stopped before production lifecycle verification so it could not consume the hosted service's invalidations.

The outbox targets Rust over loopback inside the same container. The Rust ticket-consumption URL includes `/api/v1`; the frontend uses the public WSS URL. Provider `PORT` overrides a local `REALTIME_PORT` and the service binds externally.

## Issues resolved

| Issue | Resolution and evidence |
|---|---|
| Function override did not match a built Vercel function | Removed the unsupported `functions` pattern and retained native NestJS detection. |
| Native API startup did not complete HTTP requests | Replaced module-level awaited startup with standard NestJS bootstrap; public liveness/readiness returned 200. |
| Database certificate lookup assumed repository-root layout | Package-relative public CA lookup; relocation regression and deployed artifact membership verified. |
| Continuous worker unsuitable inside request-driven API | Disabled automatic outbox interval on Vercel; moved delivery to the supervised Render container. |
| Container must listen on provider-assigned interface/port | Added provider-port precedence, external binding and an actual-process health regression. |
| Local `.env` retained development URLs | Set frontend origin, API-internal URL and loopback delivery port to their deployed values. |
| Paid Render creation required a card | Used the Free compute plan; no card or paid upgrade. |

## Reproducible verification

```bash
npm test
npm run build:web
cargo clippy --manifest-path apps/realtime/Cargo.toml --all-targets -- -D warnings

# Default smoke is read-only; set the three public target variables first.
SMOKE_API_URL=https://buntu-commons-api.vercel.app/api/v1 \
SMOKE_WEB_URL=https://buntu-commons-web.vercel.app \
REALTIME_URL=https://buntu-commons-realtime.onrender.com npm run smoke

# Opt-in e2e: additionally provide SMOKE_DEMO_PASSWORD privately and
# SMOKE_ALLOW_DEMO_WRITES=true, then run npm run test:e2e.
```

`apps/api/src/**/*.spec.ts` covers booking time bounds and deployment lifecycle settings. `apps/api/test/production.e2e-spec.ts` exercises real HTTP permissions, concurrent overlapping reservations, two authenticated realtime clients, staff-only check-in/replay protection and checkout interval release. It visibly skips without the explicit write gate and does not count as a passing production run when skipped.

On 7 December 2026 the production e2e run passed **6/6 reported tests**, no failures/skips/cancellations. This is one lifecycle flow with five focused subtests, not six separate database resets. Writes are restricted to the synthetic demo venue and booking records; unrelated data is not reset. See [verification evidence](docs/verification.md).

## Operating limits and rollback

Render Free sleeps after 15 minutes without inbound traffic and may need approximately a minute to wake. Database polling by the outbox worker is not an always-on hosting guarantee; delivery pauses while the instance sleeps and resumes when it wakes. Warm the health endpoint before a demonstration. Render also applies workspace-wide free-hour and pipeline limits; see https://render.com/docs/free.

Rollback to a previously verified Vercel deployment or Render source revision through its project dashboard. Do not roll back by truncating the database or reverting additive migrations blindly. Keep private secrets out of reports and rotate demonstration credentials before broader use. A one-month service-review reminder is scheduled for 7 January 2027; it does not stop or delete services automatically.
