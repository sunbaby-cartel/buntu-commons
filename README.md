# Buntu Commons

Buntu Commons is a team capstone project for a shared work and learning space. The team's chosen theme is **SDG 9: Industry, Innovation and Infrastructure**, with a connection to target 9.c on access to information and communications technology.

The intended application can help people discover and use shared spaces that provide useful facilities, potentially including internet access. The project does not itself provide network infrastructure or claim to measure increased internet coverage.

## Project status

This repository contains an initial shared foundation:

- A NestJS API with a public liveness endpoint and independent security components.
- A responsive React/Vite frontend with theme selection, routing, resource views,
  bookings UI, staff check-in UI, and administration UI.
- Separate package locks and local setup instructions.

**Login and registration HTTP routes, bookings routes, a database-backed catalog,
realtime integration, and administration routes are not registered in the running
API yet.** The frontend provides honest loading, error, empty, and disabled states
for features that do not yet have available backend endpoints.

## Project structure

```text
buntu-commons/
├── apps/
│   ├── api/              # NestJS API
│   └── web/              # React/Vite frontend
├── packages/
│   └── contracts/        # Draft shared API data types
├── docs/
│   └── architecture.md  # Starting boundaries and coordination
├── .env.example          # Non-secret local settings
└── package.json          # Convenience commands
```

The API and frontend are separate npm packages for now. They have individual lock files and do not use npm workspace links. This keeps their initial setup independent; the team can revisit the package structure together.

## Requirements

- Node.js 24.11 or newer and npm.
- Git and Git Bash.

## Install

From the repository root:

```bash
npm run install:api
npm run install:web
```

For a fresh local setup, copy the example settings:

```bash
cp .env.example .env
```

The root `.env` file is ignored by Git. Never commit passwords, API keys, database credentials, or real secrets. The example file contains only non-secret local defaults.

## Run locally

Open two Git Bash terminals in the repository root.

In the first terminal:

```bash
npm run dev:api
```

In the second terminal:

```bash
npm run dev:web
```

Open the frontend address printed by Vite, normally `http://localhost:5173`. The API listens locally on port 3001. Its liveness endpoint is `http://localhost:3001/api/v1/health/live`; this only confirms that the API process responds, not that a database is connected.

The frontend development proxy currently targets API port 3001. If `API_PORT` is changed in `.env`, update the proxy target in `apps/web/vite.config.ts` as well.

For a separate, temporary database-backed authentication demonstration, see the
[local auth demo](docs/auth-demo.md). It does not connect to the main API or team database.
An opt-in [catalog demo](docs/catalog-demo.md) also exercises temporary
administrator, location and resource routes.

## Build and test

From the repository root:

```bash
npm run build
npm test
```

Frontend-only checks are also available:

```bash
npm run build:web
npm run test:web
```

The API tests include the liveness endpoint and the independent password, token,
login, authorization and connection-ticket components. One authentication test
uses a newly created in-memory PostgreSQL instance and the draft schema. Other
storage tests use fake stores. The running application is not yet wired to a
database, and hosted-database concurrency and deployment are not verified.

For the implementation status and team handoffs, see [password security](docs/password-security.md),
[access tokens](docs/access-tokens.md), [login design](docs/login-design.md),
[registration design](docs/registration-design.md),
[connection tickets](docs/connection-tickets.md), and the
[account schema proposal](docs/proposals/account-schema.md). Proposed
[catalog routes](docs/proposals/catalog-http-contract.md) are also tested in
isolation but are not available from the running API. The accompanying SQL
is a draft for review and must not be applied to a shared or persistent database.

## Working together

- The agreed branch pattern is `Name/title-of-role`, for example `Yvonne/API-security-and-administration-lead`.
- Keep commits focused and describe real changes, such as `feat: add member registration` or `docs: explain API setup`.
- Each feature owner should include relevant tests and documentation. Coordinate shared contracts, database changes, and integration work with their respective owners.
- Use a separate disposable test database for database integration tests when the database is added.

The team has not yet chosen a repository license. The separate reference repository is used as a guide; direct reuse of its code requires confirmation with its owner.

Status
Source implementation: connected NestJS/React/PostgreSQL/Rust application implemented on feat/buntu-commons.
Local checks: builds, API/database tests, Rust checks and a real multi-browser journey have passed; see verification evidence for exact scope and revision.
Runtime acceptance: local disposable PostgreSQL only. Kennedy's DATABASE_URL has not been used. Not deployed.
Independent review: complete on the pre-fix snapshot; all six important findings were fixed with RED→GREEN regressions and a green full suite. One minor admin form-preservation issue is explicitly deferred in review dispositions. Hosted CI is manual-dispatch only and has not run.

Features
MEMBER/STAFF/ADMIN authentication and server-enforced ownership/roles; no staff role self-selection.
Locations, desks, entire meeting rooms and individual training seats; amenity/type/location filtering.
Database-enforced overlap prevention, adjacent reservations, cancellation and early staff check-out.
Owner QR display, staff manual-token check-in, token expiry/rotation and duplicate-scan protection.
Authenticated Rust WebSocket board with upcoming reservation indicators, reconnection snapshots and durable outbox recovery.
Admin resource/account controls, semantic responsive UI and documented test/learning workflows.
The board represents reservations and verified arrivals, not sensor-measured physical occupancy. Future reservations remain distinct from current status. Camera decoding, payments, recurring bookings, a floor-map editor and multi-tenant/per-location staff policies are not implemented.

**Stack and structure****
**Buntu Commons uses an npm-workspaces monorepo for the frontend, API and shared TypeScript contracts. Cargo manages the Rust realtime service separately. NestJS is a modular backend, not a microservice per feature.

buntu-commons/
├── apps/
│   ├── web/                 # React/Vite frontend
│   ├── api/                 # NestJS API and Prisma database layer
│   └── realtime/            # Rust/Axum WebSocket service
├── packages/contracts/      # Shared API types, event schema and fixtures
├── scripts/                 # Dev lifecycle, guarded DB tests and doc checks
├── tests/                   # Workspace, database, service and browser checks
└── docs/                    # Architecture, DOM, API, setup and learning guides

Frontend - apps/web
React, TypeScript, Vite and React Router handle the interface. Authentication state uses React Context; HTTP, venue-local time conversion and realtime connections have dedicated helpers.

apps/web/src/
├── main.tsx                 # React entry point and BrowserRouter
├── App.tsx                  # Application shell, navigation and protected routes
├── app/
│   └── auth.tsx             # Memory-only session state and authentication actions
├── components/
│   └── ResourceCard.tsx     # Shared space/availability card
├── features/
│   ├── auth/AuthPage.tsx    # Sign-in and member registration
│   ├── board/Board.tsx      # Current live board and future-interval browsing
│   ├── spaces/SpaceDetails.tsx # Space details and booking submission
│   ├── bookings/Bookings.tsx   # Member bookings, cancellation and owner QR display
│   ├── staff/CheckIn.tsx    # Manual arrival-token verification and checkout
│   └── admin/Admin.tsx     # Locations, resources, accounts and role controls
├── lib/
│   ├── api.ts              # REST requests, data hooks and location pagination
│   ├── realtime.ts         # Ticket-authenticated WebSocket and reconnect handling
│   └── time.ts             # Venue timezone conversion and safe refresh timing
└── styles.css              # Responsive application styling

Frontend tests live beside the components/helpers they exercise. UI route gates control navigation, but the API independently enforces authorization. Access tokens stay in memory; reloading requires signing in again.

**Backend — apps/api**
NestJS, TypeScript, Prisma and PostgreSQL own authentication, booking decisions and persistence. Controllers expose HTTP routes; services implement business rules; Prisma and database constraints enforce stored-data integrity.

apps/api/
├── prisma/
│   ├── schema.prisma       # Persisted models and relations
│   └── migrations/         # Versioned schema, checks and overlap exclusion
├── prisma.config.ts        # Prisma CLI configuration and root .env loading
└── src/
    ├── main.ts             # API startup, global /api/v1 prefix, CORS and body limit
    ├── app.module.ts       # Composition, throttling and health endpoints
    ├── auth/               # Registration/login, password hashing, JWT guard, WS tickets
    ├── users/              # Administrator account status and role management
    ├── locations/          # Venue creation, timezone and active status
    ├── resources/          # Space management, availability and resource locks
    ├── bookings/           # Interval validation, transactional reservation lifecycle
    ├── check-in/           # Arrival tokens, replay protection and checkout
    ├── events/             # Non-personal invalidations and durable outbox delivery
    ├── prisma/             # Database client lifecycle and UTC session invariant
    ├── common/             # Environment, strict validation, security and safe errors
    ├── test/               # API unit tests compiled for Node's test runner
    ├── bootstrap-admin.ts  # Explicit, development-confirmed administrator creation
    └── seed.ts             # Opt-in synthetic development data
    
PostgreSQL is the authority for booking availability. Half-open booking intervals allow adjacent reservations, while a database exclusion constraint prevents overlapping active bookings. State changes and outbox records commit together. Prisma-generated client files and compiled dist/ output are local build artifacts, not committed source.

**Realtime and shared contracts**
apps/realtime/src/main.rs loads configuration and starts the Rust service.

apps/realtime/src/lib.rs handles authenticated event intake, connection tickets and WebSocket fan-out. This is native WebSocket, not Socket.IO; Rust does not decide whether a booking is valid.

packages/contracts/src/ contains shared TypeScript API/event types; schemas/ and fixtures/ describe and exercise the cross-language event boundary.

There is no Redis dependency and no independently deployed Nest service for each domain.
How the layers communicate
The frontend sends an authenticated REST request to the NestJS API.
The API validates input/permissions and performs the database transaction.
A resource-changing transaction also writes a durable outbox event.
The outbox worker delivers that invalidation to the Rust service.
Rust notifies authenticated browser connections; the frontend refetches the authoritative REST snapshot.
For the full repository map, see project structure. For page/DOM hierarchy and detailed request/state transitions, see DOM structure and logic flow.

**Get started**
Use the runnable checkout containing this README, package.json and apps/. During isolated feature development it is .worktrees/implementation beneath the project directory. Full setup and environment instructions explain toolchain versions and administrator/demo bootstrap.

npm ci
cp .env.example .env
# Edit root .env locally: your development DATABASE_URL and independent strong secrets.
npm run db:generate
# Confirm the database target before applying schema changes:
npm run db:deploy
npm run build
npm run dev
Frontend: http://localhost:5173. API prefix: /api/v1 (loopback port 3001). Rust: loopback port 3002. These are local development addresses, not hosted deployment links. Keep .env private; no migrations, resets or demo seed run at startup.

npm run lint
npm test
npm run check:docs
# Explicit separate disposable test database configuration is mandatory:
npm run test:db
npm run test:e2e
See setup before integration tests: they deliberately manipulate synthetic fixture records/outbox rows and refuse non-local or non-_test targets. Unit tests, real PostgreSQL tests, browser tests and hosted deployment are distinct checks.

**Team overview**
Mariah — Member frontend and UI
Yvonne — API security and administration
Rozzie — Database and booking lifecycle
Kennedy — Realtime and live board
Swalha — Staff/admin frontend and integration QA



