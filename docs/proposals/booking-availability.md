# Draft booking-based availability

The optional SQL availability adapter reads a **proposed test-only booking read
model**. It is not wired to the main application or a real team database. It
must not be enabled against a persistent system until the booking owner has
agreed on the authoritative model and verified its behavior.

The draft uses half-open booking intervals: a booking includes its start and
excludes its end. Two intervals overlap when one starts before the other ends
and ends after the other starts. Consequently, a booking ending at 11:00 does
not block another beginning at 11:00. PostgreSQL's
[range-type documentation](https://www.postgresql.org/docs/current/rangetypes.html)
explains inclusive and exclusive interval bounds.

For the current snapshot, the query uses one database statement time. For an
explicit interval, both timestamps are required with an offset or `Z`. Confirmed
overlaps are reported as `RESERVED`; checked-in overlaps as `CHECKED_IN`;
out-of-service resources as `OUT_OF_SERVICE`; otherwise the result is `AVAILABLE`.
Cancelled and completed intervals do not block. Archived resources and inactive
locations are excluded. The result contains no member or booking identifiers.

These are proposed read semantics, not booking guarantees. The draft table has
no API to create or change bookings and does **not** enforce non-overlap. A later
booking implementation must enforce conflicts transactionally, handle check-in,
cancellation and clock races, and coordinate outbox events with the realtime
owner. The current tests use a disposable in-memory database and do not prove
multi-connection locking, deployment behavior or correctness against another
member's schema. An HTTP integration test exercises the draft adapter with an
authenticated request, including rejection of invalid time ranges. Without an
explicitly configured availability adapter the SQL resource store still returns
503 rather than guessing.
