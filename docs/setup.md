# Setup, database safety and operation

## Toolchain and packages

Local verification used Node 26.7.0, npm 12.2.2 and Rust/Cargo 1.98.1 on Linux. The team packages declare Node >=24.11.0; other OS/toolchain combinations need their own acceptance. API, web and root tools have separate lock files.

```sh
npm ci
npm run install:api
npm run install:web
# Create only if absent; preserve an existing configured .env:
test -f .env || cp .env.example .env
```

Fill root DATABASE_URL with the team's Supabase connection string. Generate JWT_SECRET and INTERNAL_SERVICE_SECRET independently with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Run that command twice and store the results locally. Both validators require canonical base64url. Do not use guessed example secrets, disclose them in chat, or commit them. Use independent server keys and keep the database connection string private.

## Supabase and migrations

The runtime has **no local database fallback**. It uses the configured DATABASE_URL, certificate-verified TLS for remote connections, a bundled public Supabase CA and an explicit UTC session. An optional DATABASE_SSL_CA_PATH can point to a custom absolute CA path. Never disable certificate verification to work around a trust error. The public certificate expires in 2031; revalidate/rotate it through Supabase's official settings when needed.

The selected runtime migration directory is `apps/api/prisma/runtime-migrations`, not the preserved older alternative under `prisma/migrations`. The deployed original baseline was verified by checksum before the additive team bridge was applied. The bridge adds Buntu authentication/audit metadata and limiter storage while retaining the old token columns through Prisma mappings. It does not rename/drop/reset tables or apply the draft SQL proposals.

**Confirm the target you own before this schema-changing command:**

```sh
npm run db:generate
npm run db:deploy
npm run build
npm run dev
```

Root generation was exercised explicitly; it delegates to an API-package script so Prisma runs in the correct directory. The coordinated dev command starts Nest, Vite and Cargo, refuses occupied configured ports, and stops its child process groups together on Linux. Windows process cleanup has not been separately verified. Separate commands are `npm run dev:api`, `npm run dev:web`, and `npm run dev:realtime`; do not run those alongside an already-running root dev session.

Local frontend: `http://localhost:5173`; API: `http://127.0.0.1:3001/api/v1`; Rust health: `http://127.0.0.1:3002/health/live`. These are local process addresses backed by Supabase, not hosted deployment URLs.

## Explicit demo seed

Set DEMO_PASSWORD in the ignored root `.env` (at least 12 characters; the verified presentation password is longer), then:

```sh
SEED_DEMO_DATA=true CONFIRM_DEVELOPMENT_DATABASE=true npm run db:seed
```

Creates three synthetic accounts, a labelled Nairobi demo venue, eight spaces and two sample bookings. Existing matching accounts/passwords are preserved; unexpected role/status or identifier collisions abort instead of promoting/overwriting records. The entire seed is transactional. A second actual run was verified not to duplicate data. Bookings use seed-time instants; rerunning preserves them rather than resetting history. Create a fresh booking through the UI for a later presentation.

Demo credentials are distributed out-of-band and verified by login. They are not published in this repository. Rotate/remove demo access before opening a production service.

## Administrator without demo data

Set ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD locally (the registration password policy is at least 15 characters), then:

```sh
CONFIRM_DEVELOPMENT_DATABASE=true npm run admin:create
```

Uses the team's first-administrator domain policy and shared administrative lock. It refuses an already-initialized installation or an existing email; it does not silently promote a member.

## Verification commands

```sh
npm test
npm run check:docs
cargo clippy --manifest-path apps/realtime/Cargo.toml --all-targets -- -D warnings
npm run smoke
```

`npm test` runs API/component/PGlite tests, frontend tests, Rust boundary tests and tooling checks. The normal smoke makes GET requests only, including real API database readiness. It does not log in or seed.

For demo-role and WebSocket checks, put SMOKE_DEMO_PASSWORD in the ignored `.env` and run `npm run smoke -- --demo`. For the explicit synthetic booking lifecycle test, run `SMOKE_ALLOW_DEMO_WRITES=true npm run smoke:booking`. That test checks the exact demo venue/resource before writing, leaves its test booking COMPLETED (or attempts scoped cancellation on failure), and never resets other records. Login limits persist, so repeated runs can legitimately return 429.

The copied older root integration fixtures contain reference-era assumptions and are not the current acceptance runner. Do not point reset/truncation tests or *_test override flags at the shared Supabase database. Current hosted acceptance is the guarded smoke surface described above, separate from isolated unit/PGlite tests.

## Troubleshooting

- Missing db:generate: run the root alias or the API package's own script, not an npm exec with the wrong working directory.
- Vite lock/occupied port: stop the verified existing project instance; do not bypass the lock or kill unrelated servers.
- Prisma transaction P2028: hosted cold connection acquisition exceeded the old two-second default. Runtime uses 15-second acquisition and 30-second transactions; the explicit seed allows 60 seconds. Do not increase limits blindly without measuring the boundary.
- Advisory-lock unsupported void: use executeRaw for the lock statement; queryRaw tries to deserialize PostgreSQL void. The real hosted failure was reproduced and corrected.
- SSL chain failure: use the provider CA and hostname verification, not rejectUnauthorized=false.
- 409 booking conflict: refresh and choose another interval. Reload sign-out is intentional memory-only authentication.
