# Proposed location and resource input rules

The API contains tested input validators for location and resource requests. They
are not yet connected to endpoints or a database. Field names, size limits,
pagination and time-zone rules are proposals for the frontend, database and
booking owners to review.

- A location has a non-empty name and a named time zone such as `Africa/Nairobi`.
  Updates may change its name, time zone or active status.
- A resource belongs to a location, has a name, type, positive capacity and a
  bounded list of distinct amenities. Updates may change its details or status.
  Resource types and statuses still need team confirmation.
- Catalog queries have bounded positive page and page-size values and an optional
  search term. Unexpected query parameters are rejected.
- An availability query may request the current snapshot, or supply both start
  and end timestamps with a time-zone offset or `Z`; the end must be later than
  the start. Optional location, resource-type and amenity filters match the current
  draft live board. The booking/database implementation must agree on interval
  semantics and enforce availability atomically; input validation alone cannot
  prevent double bookings.

Isolated location and resource controllers apply the role guard, validate requests,
return paginated data and support creating, updating and archiving records. The
resource controller also validates an availability interval before passing it to a
store. Tests use fake stores: neither controller is registered in the running API,
and the tests do not calculate real availability. The read contract currently
allows authenticated members, staff and administrators to request catalog data.
The team must decide whether inactive locations and archived resources should be
visible to each role and enforce that choice in both queries and response tests.

Data persistence, real availability queries, audit records and realtime
notifications are not implemented. The location store must recheck the actor's
current permissions inside each write transaction and commit the change, audit
record and any event atomically. The database owner must enforce integrity during
concurrent updates, while the realtime owner must agree how changes and events
are committed together. These properties need disposable-database integration tests.
