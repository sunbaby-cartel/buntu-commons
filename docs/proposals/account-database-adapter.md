# Provisional account database adapter

The account adapter implements member registration, login lookup and protected
account lookup against the **draft** `accounts` table. It uses parameterized
queries and explicitly creates public registrations with the `MEMBER` role. A
unique constraint handles duplicate canonical emails at the database boundary.
No database credentials are committed and the adapter is not registered in the
main application.

An integration test creates a fresh in-memory PostgreSQL instance using PGlite,
applies the draft SQL **only inside that disposable instance**, then exercises
registration, duplicate registration, login, a protected HTTP request and account
deactivation. The database is closed after the test. This does not modify a team
database or make the draft an approved migration.

PGlite uses a local WebAssembly build of PostgreSQL; this test does not prove
multi-process locking, production connection pooling, network behavior or all
behavior of the team's future hosted database. Review the schema, migration,
normalization, indexes, deployment and concurrency behavior with Member 3. The
real application still needs a configured and validated database connection,
route wiring, request limits, abuse controls and production integration tests.
