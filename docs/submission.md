# Buntu Commons — Capstone Submission

**Editable submission. Member declarations and hosting verification remain pending.**

## Buntu Commons

Capstone submission | Team Teletubbies | 7 December 2026


1. Project overview
Buntu Commons supports shared coworking and learning facilities. Members discover desks and rooms, reserve time and manage bookings; staff verify arrivals and checkout; administrators manage spaces and accounts. The project aligns with SDG 9 through access to shared productive infrastructure.

2. Architecture and data flow
React/TypeScript/Vite browser → REST/JWT → NestJS domain/controllers → Prisma/pg → PostgreSQL on Supabase. Booking decisions remain authoritative in PostgreSQL and the API.
A successful mutation and its outbox event commit atomically. The outbox worker sends authenticated events to the Rust/Axum/Tokio service. A browser authenticates its WebSocket with a first-frame connection ticket, receives non-personal resource invalidations and refetches authoritative REST data. Rust distributes changes; it does not decide booking eligibility.

3. Implemented feature scope
• Registration/login, hashed passwords, role/current-account checks and bounded tokens.
• Searchable spaces, amenities, venue-local date input and UTC storage.
• Booking creation/cancellation, overlap protection, owner arrival tokens, manual staff verification and early checkout.
• Account/location/resource administration and last-active-admin protection.
• Responsive light/dark/system themes, reconnect handling and stale-state visibility.

4. Repository and submission target
https://github.com/sunbaby-cartel/buntu-commons
Branch: Kennedy/Realtime-and-live-board-lead
Branch link: https://github.com/sunbaby-cartel/buntu-commons/tree/Kennedy/Realtime-and-live-board-lead
Checkout: git clone https://github.com/sunbaby-cartel/buntu-commons.git
cd buntu-commons
git switch Kennedy/Realtime-and-live-board-lead

Hosting: frontend https://buntu-commons-web.vercel.app; API https://buntu-commons-api.vercel.app/api/v1; realtime https://buntu-commons-realtime.onrender.com (Free compute; idle cold starts).

## Interface evidence

Existing repository captures of the synthetic demonstration board. These images illustrate layout and demo state; they are not evidence of the deployment currently being verified.

Desktop: resource cards, availability states, location/amenity filters and member navigation.
Tablet and mobile: responsive versions of the same board.

Sources: docs/images/desktop-board.png; docs/images/tablet-board.png; docs/images/mobile-board.png.

![Desktop board](images/desktop-board.png)
![Tablet board](images/tablet-board.png)
![Mobile board](images/mobile-board.png)

## Verification and presentation

5. Reproducible verification map
Rubric “api” directory → actual repository path apps/api. Do not rename the application merely to match shorthand.
• Unit tests: apps/api/src/bookings/booking-rules.spec.ts and apps/api/src/runtime/deployment-settings.spec.ts. Command: npm --prefix apps/api run test:unit
• API e2e: apps/api/test/production.e2e-spec.ts. Command: npm --prefix apps/api run test:e2e (root alias: npm run test:e2e). Read its environment/write guards before running.
• Domain/store tests: apps/api/test/*.test.cjs; command: npm run test:api.
• Frontend: apps/web/src/**/*.test.ts(x); command: npm run test:web.
• Rust: apps/realtime/tests/security.rs; command: npm run test:realtime.
• Full offline suite: npm test. Documentation links: npm run check:docs.

Production acceptance, 7 December 2026: all six reported tests passed in the live TypeScript e2e suite, including concurrent booking exclusion, authorization, two-client invalidations, check-in replay protection and checkout. Tested application source: 449e5c469e1efc8f5af5513c86b74c9431a9b8db.

6. Presentation / demo sequence
1. Mariah: introduce the problem; show theme/responsive layout and member sign-in, discovery and reservation.
2. Yvonne: explain authentication and demonstrate permitted versus denied role access.
3. Rozzie: explain schema and overlap constraints; show a conflicting reservation, owner token and booking state transition.
4. Swalha: show manual token entry/check-in, checkout and administrator resource management. Do not claim camera decoding.
5. Kennedy: keep a second authenticated board open; demonstrate invalidation/refetch and explain transaction → outbox → Rust.
6. Close with evidence scope and limitations. Rehearse using synthetic data; never disclose credentials or reset shared data. If hosting remains pending, clearly label the local demonstration.

7. Submission readiness
Each member: include their contribution statement on the following pages; add their own student ID; retain repository/branch and PR/commit links; attach only dated checks they actually performed; upload the required report/contribution evidence and verify the receipt.
Before final upload: complete academic details, verified public URLs and current acceptance evidence. Limitations not established here: camera-device scanning, horizontal fan-out correctness, load capacity and production readiness.

## Mariah — @mayriah

Member frontend and UI lead

Personal implementation evidence
• Expanded the starter into a routed React application with member/staff/admin navigation and frontend access gates.
• Implemented light/dark/system appearance, persisted preference, responsive styling, resource cards and venue-time helpers.
• Added authentication, space reservation, booking/QR, manual staff check-in and administration screens; improved live-board reconnect handling.

Implementation locations
apps/web/src/App.tsx; apps/web/src/app/theme.tsx; apps/web/src/features/auth/AuthPage.tsx

PR and commit evidence
PR #4: https://github.com/sunbaby-cartel/buntu-commons/pull/4
https://github.com/sunbaby-cartel/buntu-commons/commit/3030a2308510eccc5c11b6df96daa0d76d63e98d

Integration attribution
• Kennedy added the original Board and realtime client in PR #1; PR #4 modifies the Board rather than originating it.
• Yvonne established the initial frontend scaffold and shared API contracts, then corrected auth/frontend integration in PR #5.
• Swalha owns staff/admin presentation and QA responsibilities, but the audited staff/admin implementation and component tests were added in Mariah’s PR #4.

Test-definition evidence (not personal execution)
apps/web/src/app/theme.test.tsx; apps/web/src/features/admin/Admin.test.tsx. Test authorship does not establish a successful run; older acceptance fixtures may not match the current runtime.

Individual contribution statement
I expanded the React frontend into the routed Buntu Commons interface, including the member reservation journey, authentication screens, shared resource cards and responsive styles. I implemented light, dark and system appearance preferences and venue-local date helpers. My PR also introduced the staff check-in and administration screens and frontend tests, and improved the existing live board’s recovery behavior. I coordinated through the shared API contracts; Yvonne later aligned authentication and routing with the API. I am not claiming the original Rust/live-board implementation or backend booking rules.

Personal upload checklist
☐ Confirm/correct this statement and reference/paired work. ☐ Add name and student ID. ☐ Include linked PR/commit evidence and shared report. ☐ Add only personally executed, dated checks (or state none). ☐ Upload required files and verify receipt.

## Yvonne — @Ndolo-Awuor

API security and administration lead

Personal implementation evidence
• Established the shared NestJS/Vite starter and initial health test.
• Implemented password hashing, signed access tokens, active-account/auth-version and role authorization, registration/login, login throttling and one-use realtime tickets.
• Implemented account/admin and catalog controllers, transactional SQL stores, PostgreSQL wrapper, administrator protection/bootstrap, shared contracts and design proposals.
• Added a draft availability SQL reader and reconciled frontend registration, safe account/resource responses and browser routing with the temporary demo.

Implementation locations
apps/api/src/main.ts; apps/api/src/auth/password.ts; apps/api/src/users/account-administration.ts; apps/api/src/resources/sql-booking-availability.ts

PR and commit evidence
PR #2: https://github.com/sunbaby-cartel/buntu-commons/pull/2
PR #5: https://github.com/sunbaby-cartel/buntu-commons/pull/5
https://github.com/sunbaby-cartel/buntu-commons/commit/46a28b7a37c55b2ce78953779193a7d8ce981225
https://github.com/sunbaby-cartel/buntu-commons/commit/bb4be74462819c6c2faa448103eda1dcdde4feb1

Integration attribution
• PR #6 was opened by Swalha but its complete commit list is Yvonne-authored and overlaps PR #5; do not transfer authorship or count those commits twice.
• Kennedy’s PR #8 composes Yvonne’s security/catalog domains with Prisma and the actual application runtime.
• Rozzie supplies booking lifecycle, schema and transactional event creation; the availability draft is not the entire booking backend.

Test-definition evidence (not personal execution)
apps/api/test/access-guard.test.cjs; apps/api/test/access-token.test.cjs. Test authorship does not establish a successful run; older acceptance fixtures may not match the current runtime.

Individual contribution statement
I established the shared project starter and implemented the API security and administration foundations: password hashing, signed tokens, current-account and role checks, registration/login, throttling and realtime connection tickets. I added protected account, location and resource APIs, transactional SQL adapters, shared DTOs and accompanying tests/design documentation. I then aligned the frontend’s signup, account/resource responses and browser routing with the temporary demo, and added draft availability integration. Rozzie built the booking lifecycle and Kennedy later composed the persistent application runtime; I do not claim those later contributions as solely mine.

Personal upload checklist
☐ Confirm/correct this statement and reference/paired work. ☐ Add name and student ID. ☐ Include linked PR/commit evidence and shared report. ☐ Add only personally executed, dated checks (or state none). ☐ Upload required files and verify receipt.

## Rozzie — @rozzie01

Database and booking lifecycle lead

Personal implementation evidence
• Added Prisma configuration, schema/migration setup, lifecycle-managed database service and opted-in demo seed.
• Implemented validated booking create/list/get/cancel/checkout, resource-first locks, database clock checks after waits and safe conflict mapping.
• Implemented owner arrival-token issuance/rotation, hashed storage, expiry and staff check-in/replay handling, with event creation inside booking transactions.

Implementation locations
apps/api/prisma/schema.prisma; apps/api/src/bookings/bookings.controller.ts; apps/api/src/check-in/check-in.service.ts

PR and commit evidence
PR #7: https://github.com/sunbaby-cartel/buntu-commons/pull/7
https://github.com/sunbaby-cartel/buntu-commons/commit/c1df8488f8a811636225bd7caa2f44a0733d087c

Integration attribution
• The PR #7 BookingsModule explicitly documented an outstanding authorization-provider/runtime handoff to Yvonne; Kennedy resolves module composition in PR #8.
• Schema and seed are shared, with significant later Kennedy runtime migration/hosted seed changes.
• Booking/arrival user interfaces were added by Mariah; Swalha’s integration tests exercise them.

Test-definition evidence (not personal execution)
tests/booking-lifecycle.integration.test.mjs. Test authorship does not establish a successful run; older acceptance fixtures may not match the current runtime.

Individual contribution statement
I implemented the database and booking lifecycle contribution in PR #7. I added the Prisma schema/migration and client setup, booking input validation and transaction rules, owner visibility and cancellation, staff checkout, and arrival-token issuance and verification. I used resource-first locking and database clock checks after lock waits, and added transaction-side resource event creation plus safe database-error responses. I also added booking lifecycle integration tests and an opted-in seed. The final runtime composition, active migration bridge, hosted seed revisions and later race regressions are Kennedy’s follow-up work, not solely mine.

Personal upload checklist
☐ Confirm/correct this statement and reference/paired work. ☐ Add name and student ID. ☐ Include linked PR/commit evidence and shared report. ☐ Add only personally executed, dated checks (or state none). ☐ Upload required files and verify receipt.

## Kennedy — @thequietenso

Realtime and live-board lead

Personal implementation evidence
• Added Rust/Axum event intake and ticket-authenticated WebSocket fan-out, security tests, original React live board, reconnecting client and event type.
• Documented team ownership and handoffs.
• Composed existing teammate domains through Prisma runtime adapters/security providers, added active runtime migration bridge, verified-TLS connection configuration and durable outbox worker.
• Restored Cargo manifests/event fixtures and added guarded hosted demo seeding, coordinated development/smoke tooling, public API/Vercel preparation, documentation and regression tests.

Implementation locations
apps/realtime/src/lib.rs; docs/team-roles.md; apps/api/src/app.module.ts; apps/realtime/Cargo.toml

PR and commit evidence
PR #1: https://github.com/sunbaby-cartel/buntu-commons/pull/1
PR #3: https://github.com/sunbaby-cartel/buntu-commons/pull/3
PR #8: https://github.com/sunbaby-cartel/buntu-commons/pull/8 (open at attribution snapshot)
https://github.com/sunbaby-cartel/buntu-commons/commit/124358d2494d178adf3c6733dca229914169cce0
https://github.com/sunbaby-cartel/buntu-commons/commit/dd272479e4cc71ea78a5241e57eb536e0a2c1843

Integration attribution
• Integration adapts Yvonne’s security/catalog code, Rozzie’s schema and booking/check-in implementation, Mariah’s UI and Swalha’s acceptance artifacts; integration authorship does not supersede their credit.
• Resource mutation-side enqueue helper originates in Rozzie PR #7; Kennedy adds the delivery worker in PR #8.
• Current source includes later changes to tests such as health/workspace; those are extensions of Yvonne/Swalha originals.

Test-definition evidence (not personal execution)
apps/api/test/booking-runtime-races.test.cjs; apps/api/test/demo-seed-policy.test.cjs. Test authorship does not establish a successful run; older acceptance fixtures may not match the current runtime.

Individual contribution statement
I added the original Rust realtime service, authenticated event intake and first-frame-ticket WebSocket flow, the live board and reconnecting browser client, and Rust security tests. I documented team roles and handoffs. My open integration PR restores missing Cargo/contracts artifacts and connects the existing team security, catalog and booking code through runtime adapters, migrations and the outbox delivery worker. I added guarded demo seeding, coordinated development and smoke tooling, frontend API/deployment configuration, documentation and runtime regression tests. This integration preserves Yvonne’s API work, Rozzie’s booking/database work, Mariah’s frontend work and Swalha’s QA contributions; PR #8 is not yet merged and configuration alone is not deployment.

Personal upload checklist
☐ Confirm/correct this statement and reference/paired work. ☐ Add name and student ID. ☐ Include linked PR/commit evidence and shared report. ☐ Add only personally executed, dated checks (or state none). ☐ Upload required files and verify receipt.

## Swalha — @xo-slu19

Staff/admin frontend and integration QA lead

Personal implementation evidence
• Added repository acceptance-test artifacts for API roles/booking flows, browser member→staff→admin journeys, schema constraints, safe conflict mapping, outbox retry, realtime recovery, seeding and workspace/documentation checks.
• Expanded README frontend/backend structure and documentation; merged Kennedy’s team-roles PR #3 and opened PR #6.

Implementation locations
tests/api.integration.test.mjs; README.md

PR and commit evidence
PR #6 (opening/integration activity only; listed implementation commits belong to Yvonne): https://github.com/sunbaby-cartel/buntu-commons/pull/6
https://github.com/sunbaby-cartel/buntu-commons/commit/4e2ec81b54ebb97c6ec79fdc5b0eaf846254144a
https://github.com/sunbaby-cartel/buntu-commons/commit/de29102fdcdd397e3b9bd05fcf91b06f88db7bc0

Integration attribution
• No authored staff/admin implementation edits were identified for xo-slu19 in the audited reachable history; those screens and Admin component tests are added in Mariah PR #4. The staff/admin frontend lead role is assigned maintenance/presentation ownership, not established original code authorship.
• PR #6 contains 13 commits all associated with Ndolo-Awuor, overlapping PR #5; do not claim them as Swalha-written security/frontend integration.
• Several broad commit titles say booking/check-in/Rust implementation, but their actual diffs add tests only. Documentation should describe the diffs rather than repeat those titles as feature authorship.

Test-definition evidence (not personal execution)
tests/api.integration.test.mjs; tests/browser/journey.spec.ts. Test authorship does not establish a successful run; older acceptance fixtures may not match the current runtime.

Individual contribution statement
I contributed integration and acceptance-test artifacts covering API roles and booking flows, the member/staff/admin browser journey, database overlap constraints, safe conflict mapping, outbox retries, realtime recovery, seeding and workspace/documentation checks. I also expanded the README’s frontend/backend structure documentation, merged the team-roles PR and opened the staff/admin integration PR. I am responsible for staff/admin presentation and QA coordination, but the audited staff/admin screens were introduced in Mariah’s PR. My PR #6 contains Yvonne-authored integration commits, so I do not claim those implementations as my own. The committed test definitions are evidence of my repository contribution; I will separately confirm which checks I personally ran and their results.

Personal upload checklist
☐ Confirm/correct this statement and reference/paired work. ☐ Add name and student ID. ☐ Include linked PR/commit evidence and shared report. ☐ Add only personally executed, dated checks (or state none). ☐ Upload required files and verify receipt.

## Detailed contribution evidence

See [the complete contribution record](../CONTRIBUTIONS.md) for pinned source links, additional commits and recorded review evidence.

Attribution snapshot: `9eaf4bcd26a3bef7a1881ef2263f0ab0fa30c69a`, 7 December 2026. PR #8 was open at this snapshot; no main merge is asserted.
