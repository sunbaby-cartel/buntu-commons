# Logic flow and responsibility boundaries

## Authentication

A valid registration request creates MEMBER only and returns a generic HTTP 202 response; duplicate registration does not reveal whether an email already exists. Login checks the team's versioned scrypt record, active status and persistent login limits, returning HTTP 200 with a signed access token and explicit safe user fields. Each protected request verifies that token, then rereads the account's active status, role and authentication version. Account changes increment the version so old tokens stop working.

## Booking

1. The UI converts venue-local wall time to an explicit instant; invalid/DST-ambiguous input is rejected.
2. The API validates interval shape, positive duration and the team's 12-hour maximum.
3. The transaction rechecks/locks the actor, then locks location → resource → booking where applicable.
4. After the locks, a fresh database clock verifies a future start. Inactive venues/resources reject new reservations.
5. PostgreSQL's half-open interval exclusion constraint is the final overlapping-booking backstop. A conflict becomes HTTP 409.
6. The mutation and a non-personal outbox event commit together. Rust being unavailable does not roll back a committed reservation.

## Live board

The outbox worker retries delivery to Rust. A browser gets a short-lived, hashed, single-use connection ticket from the API and sends it in the first WebSocket frame, never in the URL. Rust authenticates internal consumption and limits connection lifetime. Invalidations tell browsers to refetch authoritative REST state. Reconnection refreshes the snapshot; failed same-query REST refresh retains visibly stale data. The board describes reservation/verified-arrival state, not sensor-measured physical occupancy.

## Arrival and checkout

The booking owner requests a random arrival token. Only its hash is stored. Rotation revokes older unused tokens. The window opens 15 minutes before start and closes 30 minutes after start or at booking end, whichever is earlier; token TTL is at most five minutes. Staff submit the token through the manual entry screen. Booking/token state is reread under locks, so duplicate scans report the existing transition rather than creating a second one. Staff checkout marks the booking COMPLETED and releases the remaining interval.

## Administrative changes

Controllers retain the team's domain contracts. Production Prisma adapters use the same physical account/location/resource records as bookings. Mutations recheck the actor in their transaction and write audit records. Account changes share an advisory lock and cannot remove the last active administrator. Resource/venue changes enqueue invalidations in the same transaction. Disabling is not implicit cancellation of existing reservations; staff resolve them explicitly.

See [API reference](api-reference.md), [data model](data-model.md) and [verification](verification.md) for contracts and observed evidence.
