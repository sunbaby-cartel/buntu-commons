# Proposed account administration rules

The administration component and HTTP controller are tested with fake stores in
an isolated test application; they are not connected to the running API or a real
database. The proposed `GET /api/v1/users` route lists accounts with bounded
pagination and optional search; `PATCH /api/v1/users/:id` changes the role or
active status. Both require an administrator, and responses omit password hashes.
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

Tests currently check domain decisions using a fake; they do not establish real
database isolation, atomicity, audit rollback, or protection from direct database
changes. Before enabling an endpoint, add tests for simultaneous attempts to remove
different administrators and a failure while writing the audit entry on a disposable
database. Agreement is also needed on audit retention, administrator recovery, and
how much administrative history should be visible to staff and members.
