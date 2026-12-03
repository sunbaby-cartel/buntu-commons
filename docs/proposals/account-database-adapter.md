# Provisional account database adapter

The account adapter implements member registration, login lookup and protected
account lookup against the **draft** `accounts` table. It uses parameterized
queries and explicitly creates public registrations with the `MEMBER` role. A
unique constraint handles duplicate canonical emails at the database boundary.
No database credentials are committed and the adapter is not registered in the
main application.

The provisional account directory rechecks the administrator's status and token
version, searches names and email addresses without interpreting `%` or `_` as
wildcards, and returns a deterministic page and total from one SQL snapshot. It
returns selected account fields only. Its integration test runs against the
disposable database; production search indexes and data-access policies need review.

An integration test creates a fresh in-memory PostgreSQL instance using PGlite,
applies the draft SQL **only inside that disposable instance**, then exercises
registration, duplicate registration, login, a protected HTTP request and account
deactivation. The database is closed after the test. This does not modify a team
database or make the draft an approved migration.

The PostgreSQL connection wrapper runs each transaction on one pooled client,
uses READ COMMITTED, rolls back failures and discards a connection when its state
may be uncertain. Its connection lifecycle tests use a fake pool. Application
startup still needs to configure TLS, credentials, pool limits and graceful close;
the wrapper does not create or connect a pool itself.

PGlite uses a local WebAssembly build of PostgreSQL; these tests do not prove
multi-process locking, production connection pooling, network behavior or all
behavior of the team's future hosted database. Review the schema, migration,
normalization, indexes, deployment and concurrency behavior with Member 3. The
real application still needs a configured and validated database connection,
route wiring, request limits, abuse controls and production integration tests.
