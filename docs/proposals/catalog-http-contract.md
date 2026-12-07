# Proposed catalog HTTP contract

**Draft for team review:** these controllers are tested with fake stores and with
provisional SQL stores in a disposable database. They are not registered in the
running API. With the current API prefix,
the proposed routes are:

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/locations` | Member, staff, admin | List locations with `page`, `pageSize` and optional `search`. |
| `GET /api/v1/locations/:id` | Member, staff, admin | View one location. |
| `POST /api/v1/locations` | Admin | Create a location from `name` and `timezone`. |
| `PATCH /api/v1/locations/:id` | Admin | Update `name`, `timezone` or `active`. |
| `DELETE /api/v1/locations/:id` | Admin | Archive by setting `active` to false. |
| `GET /api/v1/resources` | Member, staff, admin | List resources with pagination and optional search. |
| `GET /api/v1/resources/availability` | Member, staff, admin | Request a current snapshot or provide both `startsAt` and `endsAt`; accepts pagination, search, `locationId`, `type` and `amenity` filters. |
| `GET /api/v1/resources/:id` | Member, staff, admin | View one resource. |
| `POST /api/v1/resources` | Admin | Create a resource from `locationId`, `name`, `type`, and optional `capacity` and `amenities`. |
| `PATCH /api/v1/resources/:id` | Admin | Update `name`, `capacity`, `amenities` or `status`. |
| `DELETE /api/v1/resources/:id` | Admin | Archive by setting `status` to `ARCHIVED`. |

List responses contain `items`, `total`, `page` and `pageSize`. Availability items
contain a `resource`, a proposed availability `status` and `nextChangeAt`. The
booking owner must agree the status and timestamp semantics; the provisional SQL
adapter returns `503` until real booking-based availability exists. Invalid input
produces `400`; missing or invalid credentials produce `401`; insufficient role
produces `403`. The current draft uses `404` for missing records and `409` for
conflicts reported by a store. All of these choices require team review.
Resource responses include the associated location's ID, name, time zone and
active state so the frontend can display the correct local time and recognize an
inactive location. Additional database fields are not exposed.

Before these routes are usable, Members 2–4 need to agree database schemas,
visibility of inactive/archived data, transactional authorization, audit events,
realtime integration and booking interval semantics. No store in the running
application currently calculates whether any resource is actually free.
