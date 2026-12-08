# Team contributions

Buntu Commons combines five independently developed contributions. Coordination roles do not replace commit authorship; the entries below reflect the repository history and linked pull requests.

## Mariah — @mayriah

**Role:** Member frontend and UI.

### Individual contribution statement

I expanded the React frontend into the routed Buntu Commons interface, including the member reservation journey, authentication screens, shared resource cards and responsive styles. I implemented light, dark and system appearance preferences and venue-local date helpers. My PR also introduced the staff check-in and administration screens and frontend tests, and improved the existing live board’s recovery behavior. I coordinated through the shared API contracts; Yvonne later aligned authentication and routing with the API. I am not claiming the original Rust/live-board implementation or backend booking rules.

**Evidence:** [PR #4](https://github.com/sunbaby-cartel/buntu-commons/pull/4).

## Yvonne — @Ndolo-Awuor

**Role:** API security and administration.

### Individual contribution statement

I established the shared project starter and implemented the API security and administration foundations: password hashing, signed tokens, current-account and role checks, registration/login, throttling and realtime connection tickets. I added protected account, location and resource APIs, transactional SQL adapters, shared DTOs and accompanying tests/design documentation. I then aligned the frontend’s signup, account/resource responses and browser routing with the temporary demo, and added draft availability integration. Rozzie built the booking lifecycle and Kennedy later composed the persistent application runtime; I do not claim those later contributions as solely mine.

**Evidence:** [PR #2](https://github.com/sunbaby-cartel/buntu-commons/pull/2), [PR #5](https://github.com/sunbaby-cartel/buntu-commons/pull/5).

## Rozzie — @rozzie01

**Role:** Database and booking lifecycle.

### Individual contribution statement

I implemented the database and booking lifecycle contribution in PR #7. I added the Prisma schema/migration and client setup, booking input validation and transaction rules, owner visibility and cancellation, staff checkout, and arrival-token issuance and verification. I used resource-first locking and database clock checks after lock waits, and added transaction-side resource event creation plus safe database-error responses. I also added booking lifecycle integration tests and an opted-in seed. The final runtime composition, active migration bridge, hosted seed revisions and later race regressions are Kennedy’s follow-up work, not solely mine.

**Evidence:** [PR #7](https://github.com/sunbaby-cartel/buntu-commons/pull/7).

## Kennedy — @thequietenso

**Role:** Realtime, live board and runtime integration.

### Individual contribution statement

I added the original Rust realtime service, authenticated event intake and first-frame-ticket WebSocket flow, the live board and reconnecting browser client, and Rust security tests. I documented team roles and handoffs. My integration PR restores missing Cargo/contracts artifacts and connects the existing team security, catalog and booking code through runtime adapters, migrations and the outbox delivery worker. I added guarded demo seeding, coordinated development and smoke tooling, frontend API/deployment configuration, documentation and runtime regression tests. This integration preserves Yvonne’s API work, Rozzie’s booking/database work, Mariah’s frontend work and Swalha’s QA contributions; PR #8 is not yet merged and configuration alone is not deployment.

**Evidence:** [PR #1](https://github.com/sunbaby-cartel/buntu-commons/pull/1), [PR #3](https://github.com/sunbaby-cartel/buntu-commons/pull/3), [PR #8](https://github.com/sunbaby-cartel/buntu-commons/pull/8).

## Swalha — @xo-slu19

**Role:** Integration QA, documentation and staff/admin coordination.

### Individual contribution statement

I contributed integration and acceptance-test artifacts covering API roles and booking flows, the member/staff/admin browser journey, database overlap constraints, safe conflict mapping, outbox retries, realtime recovery, seeding and workspace/documentation checks. I also expanded the README’s frontend/backend structure documentation, merged the team-roles PR and opened the staff/admin integration PR. I am responsible for staff/admin presentation and QA coordination, but the audited staff/admin screens were introduced in Mariah’s PR. My PR #6 contains Yvonne-authored integration commits, so I do not claim those implementations as my own. The committed test definitions are evidence of my repository contribution; I will separately confirm which checks I personally ran and their results.

**Evidence:** [PR #6](https://github.com/sunbaby-cartel/buntu-commons/pull/6).

## Shared implementation and attribution

Mariah introduced the staff/admin screens and component tests; Swalha contributed acceptance-test/documentation artifacts and coordinates their presentation. PR #6 was opened by Swalha but contains Yvonne-authored implementation, so opening the pull request is distinguished from writing its commits. Kennedy’s integration preserves the original security, booking and frontend contributions. PR #8 has been merged into `main`; the integrated application and follow-up browser-branding work are now maintained there.

## Individual submission

Each member submits the shared report, the repository link, their own contribution statement and the relevant pull-request evidence. Shared project verification is documented in [the verification guide](docs/verification.md); it is not a claim that every member personally ran every test.
