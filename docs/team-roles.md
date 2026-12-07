# Buntu Commons — Five-Person Team Responsibilities

## Purpose and assumptions

This is a **proposed division of ownership** for learning, reviewing, maintaining and presenting the existing capstone. It is not a record claiming that five people originally implemented the application.

The table records the team's existing name/role allocation. GitHub name-to-handle mapping and presentation deadlines still need team confirmation. These are project-team responsibilities, not the application's MEMBER, STAFF and ADMIN permissions.

## 1. Team overview

| Person  | Primary role                                 | Section to handle                                                         | Presentation focus                                               |
| ------- | -------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Mariah  | Member frontend and UI lead                  | App shell, authentication screens, space details and member bookings      | How a member discovers and reserves a space                      |
| Yvonne  | API security and administration lead         | Authentication, account roles, locations, resources and shared API DTOs   | How the API validates requests and enforces permissions          |
| Rozzie  | Database and booking lifecycle lead          | Prisma schema, migrations, booking transactions and check-in rules        | How double booking and invalid booking transitions are prevented |
| Kennedy | Realtime and live-board lead                 | Rust service, transactional event format, outbox delivery and live board  | How committed changes reach other browsers                       |
| Swalha  | Staff/admin frontend and integration QA lead | Staff/admin screens, end-to-end acceptance and documentation coordination | How staff run the venue and how the full system is verified      |

Each person owns their section's tests, explanations and documentation. Swalha coordinates integration and documentation; they are **not responsible for writing everybody else's tests or reports**. If the team is implementing or extending sections for assessment, each person should produce genuine, reviewable contributions rather than treating this allocation as proof of past authorship.

## 2. Mariah — Member frontend and UI

**Primary files**

- `apps/web/src/main.tsx` and `apps/web/src/App.tsx` — entry point, routes, navigation and application shell.
- `apps/web/src/app/auth.tsx` — frontend session context.
- `apps/web/src/features/auth/AuthPage.tsx` — sign-in and member registration.
- `apps/web/src/features/spaces/SpaceDetails.tsx` — space details and reservation submission.
- `apps/web/src/features/bookings/Bookings.tsx` — member bookings, cancellation and owner QR display; coordinate its shared staff-checkout controls with Swalha.
- `apps/web/src/components/ResourceCard.tsx`, `apps/web/src/styles.css` and `apps/web/src/lib/time.ts` — shared presentation and venue-local time helpers.

**Responsibilities and deliverables**

- [ ] Explain and demonstrate member registration, sign-in, space details and booking management.
- [ ] Check responsive layouts, accessible labels, loading/error states and venue-local dates.
- [ ] Maintain tests for owned components/helpers and document frontend changes.
- [ ] Coordinate navigation, shared styles and route additions requested by Kennedy and Swalha.
- [ ] Maintain the relevant page hierarchy in [DOM structure](01-dom-structure.md).

**Acceptance/demo:** A member can navigate the UI, submit a reservation, find it under their bookings and cancel an eligible reservation. Explain that frontend route gates do not replace backend authorization.

## 3. Yvonne — API security and administration

**Primary files**

- `apps/api/src/auth/` and `apps/api/src/users/` — registration/login, JWT guard, connection tickets and account administration.
- `apps/api/src/locations/` and `apps/api/src/resources/` — location/resource management and availability endpoints.
- `apps/api/src/common/`, `apps/api/src/main.ts` and `apps/api/src/app.module.ts` — validation, security, error handling, startup and composition.
- `apps/api/src/bootstrap-admin.ts` — explicitly confirmed administrator creation.
- `packages/contracts/src/index.ts` — shared API DTO definitions.

**Responsibilities and deliverables**

- [ ] Explain request validation, password hashing, role checks and active-account enforcement.
- [ ] Verify public registration cannot choose STAFF or ADMIN privileges.
- [ ] Maintain paginated/searchable administrative APIs and strict availability input handling.
- [ ] Coordinate API response changes with Mariah and Swalha; coordinate connection-ticket changes with Kennedy.
- [ ] Maintain affected entries in [HTTP API reference](api-reference.md) and [setup](setup.md).

**Acceptance/demo:** Show a permitted request and a denied request, explain the difference between member/staff/admin access, and demonstrate resource administration through the API or UI with Swalha.

## 4. Rozzie — Database and booking lifecycle

**Primary files**

- `apps/api/prisma/schema.prisma` and `apps/api/prisma/runtime-migrations/` (active; the older alternative is preserved separately) — models, relations and database integrity.
- `apps/api/prisma.config.ts` and `apps/api/src/prisma/` — Prisma configuration and database lifecycle.
- `apps/api/src/bookings/` and `apps/api/src/check-in/` — booking intervals, state transitions, arrival tokens and checkout rules.
- `apps/api/src/seed.ts` — explicitly opted-in synthetic development data.

**Responsibilities and deliverables**

- [ ] Explain the data model, foreign keys, UTC storage and half-open booking intervals.
- [ ] Demonstrate overlap rejection, adjacent reservations and clock validation after lock waits.
- [ ] Explain cancellation, token expiry/rotation, duplicate-scan safety and early checkout.
- [ ] Keep business mutations and their outbox writes in the same transaction with Kennedy.
- [ ] Maintain [data model](data-model.md) and the booking/check-in portions of [logic flow](logic-flow.md).

**Acceptance/demo:** Two conflicting reservation attempts cannot both succeed; duplicate arrival scans do not create duplicate transitions; checkout releases the remaining booked interval. Database tests must use a separate disposable test target, never valuable application data.

## 5. Kennedy — Realtime and live board

**Primary files**

- `apps/realtime/src/main.rs`, `apps/realtime/src/lib.rs` and `apps/realtime/tests/security.rs` — Rust service and protocol/security tests.
- `apps/api/src/events/` — event creation and durable outbox delivery.
- `packages/contracts/src/events.ts`, `packages/contracts/schemas/` and `packages/contracts/fixtures/` — event contract and shared fixtures.
- `apps/web/src/features/board/Board.tsx` and `apps/web/src/lib/realtime.ts` — availability board and WebSocket lifecycle.

**Responsibilities and deliverables**

- [ ] Explain first-frame connection-ticket authentication and non-personal invalidation events.
- [ ] Demonstrate booking updates across two browser sessions without relying on polling to mask failures.
- [ ] Maintain reconnect handling, visibly stale snapshot retention, current/future interval separation and bounded refresh timers.
- [ ] Coordinate ticket verification with Yvonne and transaction/outbox integration with Rozzie.
- [ ] Maintain realtime sections in [architecture](architecture.md), [logic flow](logic-flow.md) and [verification](verification.md).

**Acceptance/demo:** A change in one session updates another session's board. Explain that Rust distributes notifications while PostgreSQL/NestJS remains authoritative for booking decisions. Do not claim load, outage or recovery cases were tested unless their specific checks actually ran.

## 6. Swalha — Staff/admin frontend and integration QA

**Primary files**

- `apps/web/src/features/staff/CheckIn.tsx` — staff arrival-token interface.
- Shared `apps/web/src/features/bookings/Bookings.tsx` — staff checkout controls; Mariah remains the primary file owner, so coordinate changes rather than editing independently.
- `apps/web/src/features/admin/Admin.tsx` — location, resource and account administration interface.
- `tests/browser/journey.spec.ts` and `playwright.config.ts` — complete browser journey and its orchestration.
- Shared integration tests under `tests/` — coordinate contributions from the relevant backend/realtime owners.
- `docs/README.md`, `docs/demo.md` and `docs/verification.md` — documentation navigation, demonstration and evidence coordination.

**Responsibilities and deliverables**

- [ ] Demonstrate location/resource creation, comma-separated amenity entry and account management.
- [ ] Demonstrate manual QR-token arrival verification and staff checkout; do not describe camera decoding as implemented.
- [ ] Verify administrative pagination/search, permissions, error messages and empty states.
- [ ] Coordinate full-flow acceptance checks and collect exact results from all owners.
- [ ] Assemble the presentation and documentation index; have each technical owner review their own sections.
- [ ] Track the documented minor where a failed admin save clears editing/name context; a proposed fix requires its own regression test.

**Acceptance/demo:** Show the member → staff → administrator journey and explain which checks passed locally versus what remains unverified on hosted infrastructure.

## 7. Shared-file and handoff rules

| Shared boundary                                                   | Coordination owner | Required handoff                                                                                    |
| ----------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------- |
| App routes, shared styling and shared REST helpers (`lib/api.ts`) | Mariah             | Members 4/5 agree shared changes before editing; API response changes are reviewed with Yvonne.     |
| Booking detail UI (`features/bookings/Bookings.tsx`)              | Mariah             | Swalha reviews staff-only checkout changes and exercises that flow with Rozzie.                     |
| API DTOs (`packages/contracts/src/index.ts`)                      | Yvonne             | Notify all consuming frontend/API owners when fields or response envelopes change.                  |
| Database schema and migrations                                    | Rozzie             | Members 2/4 review affected API/outbox needs; no simultaneous migration edits without coordination. |
| Event contract and outbox integration                             | Kennedy            | Members 2/3 use the agreed event helper inside their transactions.                                  |
| Shared integration tests and documentation assembly               | Swalha             | Each owner supplies their own cases, explanations and actual command results.                       |

- Work on focused branches and use pull requests; review the changed files before merging.
- Do not edit another owner's shared files without coordinating the interface change.
- Keep credentials and real `.env` values out of Git, screenshots, chat and documentation.
- Use development databases for application changes and separate disposable databases for integration tests.
- Maintain reproducible test commands and verified results in [verification](verification.md).
- Agree names, timelines and any workload adjustments as a team; no deadlines are implied by this document.

## Delivered contribution statements

The assignment of coordination roles above is distinct from commit authorship. The final [individual contribution statements](../CONTRIBUTIONS.md) identify actual implementations and shared integration credit. Use the [submission report](submission.md) for each member’s individual upload.
