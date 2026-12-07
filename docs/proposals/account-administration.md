# Proposed account administration rules

The administration component and HTTP controller are tested with fake stores and
disposable in-memory PostgreSQL in isolated applications; they are not connected
to the running API or a persistent database. The proposed `GET /api/v1/users` route lists accounts with bounded
pagination and optional search; `PATCH /api/v1/users/:id` changes the role or
active status. Both require an administrator, and responses omit password hashes.
The account listing returns `name` for the frontend and the existing
`displayName` alias; both carry the same value during the contract transition.
The database directory must recheck the actor and restrict the returned data.
The rules propose that only an active administrator can
change an account's role or active status. It rechecks the actor's current role,
status and authenticated version inside the same transaction. A role or status
change increments the target's authentication version and records an audit event.
An unchanged request does not increment the version or write an audit entry.

The last active administrator may not be demoted or disabled. The database adapter
must provide a single shared transaction-level locking strategy for **every**
operation that can change the active-administrator count, including bootstrap,
administrative edits and maintenance processes. The check, update and audit entry
must execute in one transaction, and all must roll back on failure. Merely reading
the count before an update is insufficient under concurrency. Agree the locking
strategy and bootstrap/recovery flow with Member 3 before implementation.

The provisional SQL adapter uses a transaction-scoped PostgreSQL advisory lock and
requires READ COMMITTED isolation so a count after waiting observes committed
changes. It also locks the affected account rows and writes the audit entry in the
same transaction. An in-memory PostgreSQL test checks last-administrator decisions
and rollback on an audit failure. This test does not prove behavior under separate
database processes or protect against changes that bypass the shared lock.

Before enabling an endpoint, test simultaneous attempts to remove different
administrators with separate connections to a disposable PostgreSQL server and
ensure **all** administrative paths use the same lock. Agree on lock-key ownership,
audit retention, administrator recovery and who can see administrative history.
