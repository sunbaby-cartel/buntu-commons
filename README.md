# Buntu Commons

A coworking and learning-hub capstone: members reserve desks/rooms, staff verify arrivals and checkout, administrators manage accounts and spaces, and an authenticated Rust service keeps availability boards current. The project supports **SDG 9 — Industry, Innovation and Infrastructure** through shared access to productive learning/work facilities.


## Live application

| Component | Public URL |
|---|---|
| React frontend | https://buntu-commons-web.vercel.app |
| NestJS API base | https://buntu-commons-api.vercel.app/api/v1 |
| API database readiness | https://buntu-commons-api.vercel.app/api/v1/health/ready |
| Rust realtime health | https://buntu-commons-realtime.onrender.com/health/live |
| Authenticated WebSocket | `wss://buntu-commons-realtime.onrender.com/ws` |

Current offline acceptance: **103/103 tests passed** (66 API, 23 frontend, 5 Rust, 9 tooling); frontend build and strict Clippy passed.

Verified on 7 December 2026 against application source `449e5c469e1efc8f5af5513c86b74c9431a9b8db`: the public production TypeScript e2e flow passed all six reported tests (parent plus five focused subtests), exercising the real Supabase-backed booking lifecycle and two authenticated WebSocket clients. WebSocket connections require a single-use API-issued ticket; opening the URL without authentication is not an acceptance test.

**Demo hosting limit:** the Render instance uses Free compute, not an always-on paid instance. It can sleep after 15 minutes without inbound traffic and take about a minute to wake. Open its health URL before demonstrating realtime behavior. Data remains in Supabase; bookings are not stored in the container filesystem. See [deployment details](DEPLOYMENT.md).



### Browser branding

The frontend now reuses the existing green **b.** mark as its browser favicon: a self-contained [SVG](apps/web/public/buntu-commons-icon.svg), a [16/32/48px ICO fallback](apps/web/public/favicon.ico), and a [180px touch icon](apps/web/public/apple-touch-icon.png). Vite copies these assets into the production build; no runtime font or image service is required. All application routes share the icon declarations in `apps/web/index.html`. Three regressions check the markup and real icon formats. If an already-open browser tab retains the old empty icon, hard-refresh or reopen the application.

## Integration status — 7 December 2026

| Area                   | Evidence / boundary                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Source                 | Team implementations preserved; missing Rust manifests/contracts restored; actual application modules and Prisma adapters composed   |
| Offline checks         | API/frontend/Rust builds and tests passed; final command evidence in [verification](docs/verification.md)                            |
| Actual runtime         | Local Nest + Vite + Rust connected to the supplied **Supabase** database with verified TLS, not a local application database         |
| Hosted-data acceptance | Three role logins, permissions, concurrent booking exclusion, token check-in/replay, checkout and two-client invalidations exercised |
| Independent review     | No Critical/Important blockers; one Minor smoke cleanup issue fixed with regression tests and hosted rerun                           |
| Deployment             | No frontend/API/WSS production deployment performed or verified; Vercel frontend configuration is preparation only                   |

Working branch: **`main`**. [PR #8](https://github.com/sunbaby-cartel/buntu-commons/pull/8) has been merged; `main` now contains the integrated application and submission documentation.

![Buntu Commons desktop live board showing only synthetic Supabase demo spaces](docs/images/desktop-board.png)

[Tablet capture](docs/images/tablet-board.png) · [Mobile capture](docs/images/mobile-board.png) · [Capture method and smoke evidence](docs/verification.md)

## Links

- [Team repository](https://github.com/sunbaby-cartel/buntu-commons)
- [Documentation index](docs/README.md) · [DOM structure](docs/01-dom-structure.md) · [Project structure](docs/02-project-structure.md)
- [HTTP API reference](docs/api-reference.md) · [Data model / ER diagram](docs/data-model.md) · [Logic flow](docs/logic-flow.md)
- [Setup and safe Supabase operation](docs/setup.md) · [Hosting advice](docs/hosting.md) · [Team ownership](docs/team-roles.md)
- [Dependency decisions](docs/dependencies.md)

## What works

- Generic MEMBER registration, separate login, versioned scrypt password records, bounded JWTs and active-account/role/version rechecks.
- Paginated account/location/resource administration, last-active-admin protection, amenities as resource labels, inactive/archive controls.
- Venue-local date input with explicit UTC instants; PostgreSQL half-open exclusion constraints reject concurrent double booking.
- Owner arrival tokens, hashed storage, rotation/expiry, staff verification, duplicate-scan handling and early checkout.
- Transactional outbox → authenticated Rust intake → first-frame-ticket WebSockets → authoritative REST refresh. No private booking/user data in invalidations.
- Responsive member/staff/admin UI with the team's themes, stale-state handling and reconnection refresh.
- Explicitly opted-in, repeat-safe synthetic demonstration data and hosted lifecycle smoke, without resetting existing records.

## Stack and architecture

| Layer        | Implementation                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| Frontend     | React, TypeScript, Vite, React Router, Vitest/Testing Library                                                      |
| API/domain   | NestJS, TypeScript, Zod, JOSE; existing team security/catalog domain code                                          |
| Persistence  | Prisma 7 + pg adapter, PostgreSQL on Supabase, provider CA and UTC sessions                                        |
| Realtime     | Rust/Axum/Tokio, bounded WebSockets and authenticated event intake                                                 |
| Verification | Node test runner, isolated PGlite store tests, Cargo tests/Clippy, Playwright captures and guarded real-data smoke |

```text
Browser ── REST/JWT ──> NestJS domain/controllers ──> Prisma/pg ──> Supabase
   │                           │ mutation + outbox commit atomically
   │ first-frame ticket        └─ outbox worker ──> Rust authenticated intake
   └────────────────────────────────────────────── Rust WebSocket invalidation
                                      browser refetches authoritative REST
```

This is a team monorepo with **independent npm lock files**, not a conversion back to the earlier reference's npm workspaces. Rust remains a separate Cargo crate.

## Start locally with Supabase

Prerequisites verified locally: Node 26.7.0, npm 12.2.2, Rust/Cargo 1.98.1 on Linux. See [setup](docs/setup.md) for environment and migration boundaries.

```sh
npm ci
npm run install:api
npm run install:web
test -f .env || cp .env.example .env
# Fill DATABASE_URL and independent JWT_SECRET / INTERNAL_SERVICE_SECRET locally.
npm run db:generate
# Schema-changing: confirm the Supabase target you own before applying reviewed migrations.
npm run db:deploy
npm run build
npm run dev
```

Local-only addresses: frontend `http://localhost:5173`, API `http://127.0.0.1:3001/api/v1`, Rust `http://127.0.0.1:3002`. These are not hosted URLs. The supplied Supabase target was actually migrated and verified; subsequent `db:deploy` uses the reviewed additive lineage rather than resetting data.

### Demonstration accounts and spaces

| Role   | Synthetic account          |
| ------ | -------------------------- |
| ADMIN  | `demo-admin@example.test`  |
| STAFF  | `demo-staff@example.test`  |
| MEMBER | `demo-member@example.test` |

Demo credentials are distributed out-of-band and **not committed here**. The Nairobi demo venue contains Demo Desk 1–4, Demo Meeting Room A/B and Demo Training Seat 1–2, with appropriate amenity labels and two seed-time sample bookings. The seed was run twice against Supabase without duplicating its content. It refuses wrong-role/inactive account reuse rather than silently promoting/reactivating identities.

Set DEMO_PASSWORD in the ignored `.env`, then explicitly opt in:

```sh
SEED_DEMO_DATA=true CONFIRM_DEVELOPMENT_DATABASE=true npm run db:seed
```

Seed-time booking history is preserved on reruns. For a later presentation, create a fresh reservation through the member UI. Rotate/remove demo access before public production use.

## Verification

```sh
npm test
npm run check:docs
cargo clippy --manifest-path apps/realtime/Cargo.toml --all-targets -- -D warnings
npm run smoke
# Optional role checks; requires local SMOKE_DEMO_PASSWORD:
npm run smoke -- --demo
# Explicit synthetic writes, never a database reset:
SMOKE_ALLOW_DEMO_WRITES=true npm run smoke:booking
```

The hosted lifecycle smoke confirmed **201 + 409** for simultaneous overlapping requests, matching invalidations at two authenticated clients, owner-token issuance, staff-only acceptance/replay safety and checkout → AVAILABLE. It retains a completed synthetic test booking, not a clean-room/reset database. Exact current results, viewport/DPR metadata and limits are [documented](docs/verification.md).

The normal test command uses isolated unit/component/PGlite tests; those do not prove hosted deployment or load capacity. Copied reference-era reset/integration scripts are not the current acceptance runner and must not be aimed at shared Supabase.

## Frontend, backend and realtime structure

```text
apps/
├── web/src/
│   ├── App.tsx / app/           # Router, auth context and themes
│   ├── components/             # Resource cards
│   ├── features/               # auth, board, spaces, bookings, staff, admin
│   └── lib/ / styles.css       # HTTP/time/WebSocket helpers and responsive styles
├── api/
│   ├── src/auth/ / users/      # Team security, accounts and role policy
│   ├── src/locations/ / resources/ / catalog/
│   ├── src/bookings/ / check-in/
│   ├── src/runtime/            # Prisma adapters + security/provider composition
│   ├── src/database/ / prisma/ # Verified TLS, UTC and database lifecycle
│   ├── src/events/             # Outbox/event publishing
│   ├── prisma/runtime-migrations/ # Active original baseline + additive bridge
│   ├── certs/                 # Public Supabase CA
│   └── test/                  # Domain, store, race and composition tests
└── realtime/
    ├── Cargo.toml / Cargo.lock
    ├── src/main.rs / src/lib.rs
    └── tests/                  # Security and provider-port health acceptance
packages/contracts/             # DTOs, JSON event schema and fixtures
scripts/                        # Coordinated dev, smoke, captures, docs checking
docs/                           # All guides, learning records and screenshots
```

[Complete annotated tree](docs/02-project-structure.md).

## Team and contribution workflow

| Teammate | Primary ownership                       |
| -------- | --------------------------------------- |
| Mariah   | Member frontend and UI                  |
| Yvonne   | API security and administration         |
| Rozzie   | Database and booking lifecycle          |
| Kennedy  | Realtime and live board                 |
| Swalha   | Staff/admin frontend and integration QA |

[Detailed responsibilities, review handoffs and presentation plan](docs/team-roles.md). Ownership is a coordination guide, not an authorship scorecard; Git history records contributions.

Team-confirmed GitHub collaborators: [@mayriah](https://github.com/mayriah), [@Ndolo-Awuor](https://github.com/Ndolo-Awuor), [@rozzie01](https://github.com/rozzie01), [@xo-slu19](https://github.com/xo-slu19), [@thequietenso](https://github.com/thequietenso).

Keep feature work scoped, coordinate shared contracts, run owned tests plus the integration checks, and use several focused commits. Do not overwrite another person's implementation merely to match an earlier reference tree. Never commit `.env`, database URLs, generated passwords, runtime logs or dependencies. PR #8 is merged into `main`; keep future changes scoped and reviewed.

## Hosting and remaining boundaries

The frontend and request-driven NestJS API are deployed as separate Vercel projects. One Render Free web-service container supervises Rust and the standalone Node outbox worker. Both use the existing Supabase database with verified TLS. The Vercel API does not run the continuous outbox loop.

The public production e2e flow is verified; hosted CI, physical camera-device acceptance, horizontal fan-out and load capacity are not claimed. Free Render compute may sleep and is suitable for this capstone demonstration, not an uptime guarantee. No paid Render instance or card was added. [Deployment runbook](DEPLOYMENT.md) · [Individual contributions](CONTRIBUTIONS.md) · [Submission report](docs/submission.md).

## License and acknowledgement

No project license file has been supplied; do not infer an open-source redistribution grant from repository visibility. Preserve team authorship/history and agree licensing together. The earlier [Kennedy reference implementation](https://github.com/thequietenso/buntu-commons) informed integration, but the team's separate domain/security/frontend contributions were retained.
