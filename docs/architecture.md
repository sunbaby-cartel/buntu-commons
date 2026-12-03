# Starting architecture and team boundaries

## Purpose

The team intends to build a shared work and learning space application aligned with SDG 9 and its interest in access to information and communications technology. The team should validate the specific users, problem, and intended impact before claiming outcomes.

## Current implementation

```text
Browser → React/Vite starting page
Developer → GET /api/v1/health/live → NestJS API
```

The API response is a process liveness check. It does not check database connectivity, identity, or permissions. Security and catalog components have isolated tests, but no database, authentication endpoints, booking, or realtime service is connected to the running application yet.

## Planned boundaries

These are coordination points, not features that already exist:

- **Frontend:** member-facing pages and interactions; coordinate changes with the member responsible for the UI.
- **API security and administration:** authentication, authorization, accounts, resource administration, shared request/response contracts, and their tests.
- **Database and bookings:** data model, migrations, booking transactions, and check-in rules; agree changes with the database owner.
- **Realtime:** any event contract, delivery service, and live updates; agree authentication and message formats with the realtime owner.
- **Integration:** each member owns tests for their work; the integration owner coordinates end-to-end checks.

## Development principles

- Enforce permissions in the API, not only in the browser.
- Reject malformed or unexpected input and use useful, non-sensitive error responses.
- Keep real credentials and private data out of source control.
- Coordinate changes to shared interfaces before implementing them.
- Use a separate disposable database for integration tests once a database is introduced.
- Record tests actually run and distinguish verified behavior from plans.

The specific models, operational policies, SDG outcomes, and deployment approach remain team decisions.
