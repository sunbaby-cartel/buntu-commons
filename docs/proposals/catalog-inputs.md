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
- An availability query requires explicit timestamps with a time-zone offset or
  `Z`, and its end must be later than its start. The eventual booking/database
  implementation must agree on interval semantics and enforce availability
  atomically; input validation alone cannot prevent double bookings.

The validators do not implement authorization, data persistence, resource
availability, pagination queries, audit records or realtime notifications. The
database owner must enforce integrity during concurrent updates, while the realtime
owner must agree how changes and events are committed together. HTTP routes must
apply the role guard and translate validation failures to safe client responses.
