# Verification — 7 December 2026

Machine-readable, sanitized evidence: [verification-evidence.json](verification-evidence.json). Raw logs, generated passwords and connection metadata remain ignored locally. This is actual execution evidence, not example stdout or a hosted-deployment claim.

## Automated acceptance

| Command/surface                                                                      | Actual result                                                              |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `npm test` → API                                                                     | 53 passed, 0 failed                                                        |
| `npm test` → frontend                                                                | 20 passed                                                                  |
| `npm test` → Rust integration boundary                                               | 4 passed; other Cargo targets contain zero tests                           |
| `npm test` → tooling/docs/config                                                     | 3 passed                                                                   |
| Combined automated tests                                                             | 80 passed                                                                  |
| `npm run build`                                                                      | API/contracts, frontend and Rust build exited 0                            |
| `cargo clippy --manifest-path apps/realtime/Cargo.toml --all-targets -- -D warnings` | Exited 0                                                                   |
| Root/API/web `npm audit --json`                                                      | Zero known vulnerabilities at this checkpoint                              |
| Root `npm run db:generate`                                                           | Passed after correcting the Prisma working-directory alias                 |
| Source-only frontend install/build                                                   | Fresh scratch export, no `.env`, API install or server credentials: passed |

The API tests include real Nest module composition (unauthenticated resources now 401, not missing 404), lock-order/revoked-actor regressions, seed identity policy, existing authentication/catalog component tests and isolated PGlite database stores. These tests do not connect the application to a local production database or reset Supabase.

## Actual Supabase acceptance

The original deployed migration checksum was verified, the additive runtime bridge applied, and the explicitly authorized demo seed completed twice. Demo-only verification confirmed three roles, eight synthetic resources and preserved existing identity/status policy.

The final `SMOKE_ALLOW_DEMO_WRITES=true npm run smoke:booking` passed **19 reported checks**:

- API liveness and real database readiness, Rust health, frontend HTML and unauthenticated resource rejection.
- Actual ADMIN/STAFF/MEMBER logins; member/staff account-administration denial; administrator listing; member bookings and live availability.
- Single-use connection ticket and authenticated Rust WebSocket readiness.
- Concurrent overlap: one HTTP 201 and one HTTP 409 on the same synthetic resource/time range.
- Transactional outbox delivery of the matching change to **two authenticated WebSocket clients**.
- Owner token issuance, member/staff permission boundary, staff verification and duplicate-scan protection.
- Staff checkout followed by COMPLETED → AVAILABLE for the remaining interval.

A separate raw `pg` read verified client TLS encryption **and certificate authorization**, UTC session, exact requested start/end instants stored in PostgreSQL, and the resulting synthetic booking COMPLETED. Checking backend `pg_stat_ssl` alone would not establish the client-to-pooler TLS hop.

The write smoke validates the dedicated demo location and resource before creating a reservation. Completed smoke history is retained; failure cleanup only attempts cancellation of the booking created by that run. No resets, unrelated tables, user promotions or silent password changes are part of acceptance.

## Browser evidence

Playwright signed in as the synthetic demo member, selected only the labelled demo venue, waited for real network-backed resource cards and live state, and captured two passes at three viewports. Both passes produced matching hashes, with **zero browser page errors**.

| Capture                             | CSS viewport | DPR | Scope                                         |
| ----------------------------------- | ------------ | --- | --------------------------------------------- |
| [Desktop](images/desktop-board.png) | 1440 × 1000  | 1   | Full page                                     |
| [Tablet](images/tablet-board.png)   | 1024 × 768   | 1   | Full page                                     |
| [Mobile](images/mobile-board.png)   | 390 × 844    | 3   | Full page, therefore taller than the viewport |

Exact image pixel dimensions, byte sizes and SHA-256 values are in the JSON evidence. Stabilization used reduced-motion emulation, capture-session-only animation/caret CSS and a display clock fixed to the actual capture start. Data/network were real, not mocked; these interventions are not claims that the unmodified application implements reduced-motion accessibility. Desktop and original-resolution mobile crop were visually inspected for clipping and accidental secret/unrelated-data exposure.

## Boundaries

No remote frontend/API/WSS deployment, GitHub-hosted CI run, real camera hardware test, load/capacity acceptance or horizontally distributed fan-out was performed. The local runtime uses real Supabase; unit/PGlite results and frontend build preparation are separate kinds of evidence. Copied legacy reference tests with old register-with-token/reset assumptions are not represented as passing current integration tests.

Independent review found no Critical/Important blockers; its Minor cleanup fix was regression-tested and the real hosted smoke rerun on executable checkpoint `bb68ee5`. Full dispositions are recorded in [verification](verification.md). Group-main integration and production rollout remain separate decisions.

## Code review

Static review of the integrated runtime found no Critical or Important blockers. A Minor concurrent-smoke cleanup issue was fixed with three regression tests: successful returned booking IDs are retained before request failures are evaluated, and cleanup attempts each known ID independently. A fully lost creation response can still require manual inspection; the smoke never performs broad cancellation or database resets. The post-fix full suite and hosted lifecycle smoke passed on executable checkpoint `bb68ee5`. Static review did not independently execute the runtime tests.
