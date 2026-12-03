# Buntu Commons

Buntu Commons is a team capstone project for a shared work and learning space. The team's chosen theme is **SDG 9: Industry, Innovation and Infrastructure**, with a connection to target 9.c on access to information and communications technology.

The intended application can help people discover and use shared spaces that provide useful facilities, potentially including internet access. The project does not itself provide network infrastructure or claim to measure increased internet coverage.

## Project status

This repository currently contains an initial shared foundation:

- A NestJS API with a public liveness endpoint.
- A minimal React frontend.
- Separate package locks, local setup instructions, and API tests.
- Tested authentication building blocks and a draft account schema for team review.

**Login and registration endpoints, protected routes, bookings, a database, realtime updates, and administration are not implemented yet.** The security components are not connected to HTTP routes or persistent storage; these features will be developed by the team in focused branches.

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
