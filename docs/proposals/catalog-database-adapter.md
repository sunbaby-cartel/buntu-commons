# Draft catalog database integration

The catalog schema and SQL adapters are provisional and are tested only against a
newly created in-memory PostgreSQL database. Do not apply the draft schema to a
shared or persistent database. The database, booking and realtime owners must
agree on models, constraints, visibility, migration and event handling.

The location adapter rechecks the administrator inside each write transaction,
stores an audit entry with the change and queues non-personal resource
invalidation events when a location changes. The test verifies that a failed
audit write rolls the change and queued events back. A location update locks the
location before its resources; resource writers must follow the same order.

The resource adapter protects writes, rejects duplicate resource names within a
location, stores an audit record and queues versioned resource events in the same
transaction. The current adapter deliberately reports availability as unavailable
instead of claiming a space is free without booking data. It has also been tested
only against a disposable database.

The outbox is a draft persistence boundary, not a working delivery service. Its
format, ordering, retry policy and integration with bookings must be agreed with
the realtime owner. The test does not prove behavior under simultaneous separate
PostgreSQL connections. Location visibility, large locations and lock contention
also need review. No actual resource availability or booking semantics are defined
by this draft.
