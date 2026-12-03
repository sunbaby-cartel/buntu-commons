# Proposal: account data for authentication and authorization

**Status: draft for team review; not an implemented schema or migration.**
Member 3 owns the shared database schema and migration history. This proposal and
the accompanying SQL are a starting point for discussion and must not be applied
to a shared or persistent database as-is. Automated tests may apply it to a newly
created disposable in-memory database. The eventual migration must be authored or agreed with
Member 3, integrated with the actual schema, and verified on a disposable database.

## Why these fields are needed

| Field | Purpose |
| --- | --- |
| `id` | Stable, application-generated UUID that identifies the account. |
| `display_name` | Name displayed to other users where appropriate. |
| `email` | Canonical sign-in identifier, unique across accounts. |
| `password_hash` | Versioned password hash; never the password itself. |
| `role` | `MEMBER`, `STAFF`, or `ADMIN`; public registration always uses `MEMBER`. |
| `active` | Blocks an inactive account from accessing protected endpoints. |
| `auth_version` | A counter that can invalidate existing access tokens after a security-sensitive account change. |
| `created_at`, `updated_at` | UTC-aware account creation and update times. |

The draft uses UUIDs supplied by the application and PostgreSQL's timestamp with
time zone. `updated_at` must be updated by the application or a database trigger;
its default only sets the initial value. Login logic is tested using a fake account
store, but no persistent account database is connected yet.

## Invariants the complete system must enforce

- Public registration cannot set a privileged role, active state, or token version.
- Define email normalization and supported characters consistently across API and
  database, then enforce uniqueness in the database to handle concurrent requests.
  The draft only sketches normalized lowercase/trimmed storage; agree exact email
  and Unicode behavior before implementation.
- Every protected request must verify the token and use current account status and
  permissions. A role claim alone must not keep a demoted or disabled user active.
- Password change, account disablement and other security-sensitive events should
  increment `auth_version` atomically and be checked against tokens. Decide exact
  revocation rules and concurrent-update handling with the team.
- Protect the final active administrator against deactivation or demotion. This
  requires a transaction and a shared locking/serialization strategy: two concurrent
  requests must not each remove a different last administrator. Define a safe,
  auditable bootstrap and recovery procedure with the team.
- Never return password hashes in API responses or include passwords, bearer tokens,
  or hashes in logs. Establish retention and deletion policies for account data.

## Decisions and handoff

Member 3 should review naming, data types, email uniqueness, migration ordering,
locking, retention, and relations to bookings and audit records. Members 1 and 5
should review account fields and error responses; Member 4 should coordinate ticket
storage and revocation. The sample SQL intentionally does not define the rest of
the schema, session storage, audit history, email verification or password reset.
These need their own agreed design and tests before being represented as features.
