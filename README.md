# Buntu Commons

Buntu Commons is a team capstone project for a shared work and learning space. The team's chosen theme is **SDG 9: Industry, Innovation and Infrastructure**, with a connection to target 9.c on access to information and communications technology.

The intended application can help people discover and use shared spaces that provide useful facilities, potentially including internet access. The project does not itself provide network infrastructure or claim to measure increased internet coverage.

## Project status

This repository currently contains an initial shared foundation:

- A NestJS API with a public liveness endpoint.
- A minimal React frontend.
- Separate package locks, local setup instructions, and one API test.

**Authentication, permissions, bookings, a database, realtime updates, and administration are not implemented yet.** These will be developed by the team in focused branches.

## Project structure

```text
buntu-commons/
├── apps/
│   ├── api/              # NestJS API
│   └── web/              # React/Vite frontend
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

## Build and test

From the repository root:

```bash
npm run build
npm test
```

The current API test starts a local HTTP server on an automatically chosen port, checks the liveness response, and verifies that an unknown route returns 404. It does not exercise authentication or a database because those features do not yet exist.

## Working together

- The agreed branch pattern is `Name/title-of-role`, for example `Yvonne/API-security-and-administration-lead`.
- Keep commits focused and describe real changes, such as `feat: add member registration` or `docs: explain API setup`.
- Each feature owner should include relevant tests and documentation. Coordinate shared contracts, database changes, and integration work with their respective owners.
- Use a separate disposable test database for database integration tests when the database is added.

The team has not yet chosen a repository license. The separate reference repository is used as a guide; direct reuse of its code requires confirmation with its owner.
