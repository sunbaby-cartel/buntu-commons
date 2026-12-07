# HTTP API reference — integrated team runtime

Base prefix: `/api/v1`. JSON requests; bearer JWT on protected routes. Common errors are 400 invalid input, 401 missing/invalid/inactive/version-revoked authentication, 403 insufficient role, 404 absent or concealed ownership target, and 409 lifecycle/conflict rules. Internal exception details and credentials are not returned. Pagination uses `{items,total,page,pageSize}`; normal page defaults are 1/20 with maximum pageSize 100.

## Authentication / internal service

| Method | Full route                            | Access and input                                              | Response / status                                                                                        |
| ------ | ------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/auth/register`               | Public; displayName/name, email, password; cannot choose role | Valid accepted/duplicate requests: generic 202 message; invalid 400; creates MEMBER only                 |
| POST   | `/api/v1/auth/login`                  | Public; email, password; persistent rate limits               | 200 `{accessToken,user}`; invalid credentials 401, throttled 429; token contains current account version |
| POST   | `/api/v1/auth/ws-ticket`              | Signed-in active account                                      | 200 `{ticket,expiresAt}`; raw single-use ticket is sent only in the first WebSocket frame                |
| POST   | `/api/v1/internal/ws-tickets/consume` | Authenticated internal service; ticket                        | Safe subject/expiry acceptance or denial; not a browser/public authentication bypass                     |

Passwords follow the team's versioned scrypt/length policy. Login user projection includes id, name/displayName, email, role, active; hashes are never returned. There is no `/auth/me` endpoint or register-with-token contract.

## Locations

| Method | Full route              | Access and input                             | Response / status                                       |
| ------ | ----------------------- | -------------------------------------------- | ------------------------------------------------------- |
| GET    | `/api/v1/locations`     | Active account; page, pageSize, search       | 200 location page; non-admin visibility policy applies  |
| GET    | `/api/v1/locations/:id` | Active account; UUID                         | 200 safe location or 404                                |
| POST   | `/api/v1/locations`     | ADMIN; name, IANA timezone                   | 201 location                                            |
| PATCH  | `/api/v1/locations/:id` | ADMIN; supported name/timezone/active fields | 200 updated location                                    |
| DELETE | `/api/v1/locations/:id` | ADMIN                                        | 200 deactivated location; not physical history deletion |

Location fields: id, name, timezone, active. Runtime timestamps exist but the catalog serializer deliberately exposes only its explicit public fields.

## Resources and availability

| Method | Full route                       | Access and input                                                          | Response / status                                                                |
| ------ | -------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| GET    | `/api/v1/resources`              | Active account; page, pageSize, search                                    | 200 resource page                                                                |
| GET    | `/api/v1/resources/availability` | Active account; locationId, optional type/amenity/startsAt/endsAt, paging | 200 authoritative availability snapshot; intervals must be explicit ISO instants |
| GET    | `/api/v1/resources/:id`          | Active account; UUID                                                      | 200 safe resource or 404                                                         |
| POST   | `/api/v1/resources`              | ADMIN; locationId, name, type, capacity, amenities                        | 201 resource; inactive location/conflict rejected                                |
| PATCH  | `/api/v1/resources/:id`          | ADMIN; supported name/type/capacity/amenities/status fields               | 200 resource                                                                     |
| DELETE | `/api/v1/resources/:id`          | ADMIN                                                                     | 200 archived resource, preserving reservations/history                           |

Resource catalog fields include id, locationId, name, type, capacity, amenities, status and safe location where included. Types: DESK, MEETING_ROOM, TRAINING_SEAT. Status: ACTIVE, OUT_OF_SERVICE, ARCHIVED. Amenities are an array of labels, not a separate CRUD resource. Catalog serialization is explicit; booking-nested resources may additionally include version metadata. Availability adds reservation state and future boundary metadata; it is not a physical-occupancy sensor API.

## Bookings and arrival

| Method | Full route                            | Access and input                                                   | Response / status                                                                           |
| ------ | ------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/bookings`                    | MEMBER/STAFF/ADMIN creating for self; resourceId, startsAt, endsAt | 201 BookingDto; 409 overlap/inactive/lifecycle constraint; positive interval <=12h          |
| GET    | `/api/v1/bookings`                    | MEMBER own only; STAFF/ADMIN operational list; page/pageSize       | 200 booking page                                                                            |
| GET    | `/api/v1/bookings/:id`                | Owner or STAFF/ADMIN                                               | 200 booking; concealed targets 404                                                          |
| POST   | `/api/v1/bookings/:id/cancel`         | Owner or permitted STAFF/ADMIN                                     | 200 booking, eligible CONFIRMED transition only                                             |
| POST   | `/api/v1/bookings/:id/check-in-token` | Booking owner only                                                 | 200 raw token and expiry; hash stored; valid arrival window required                        |
| POST   | `/api/v1/bookings/:id/check-out`      | STAFF/ADMIN                                                        | 200 COMPLETED booking; remaining interval becomes free                                      |
| POST   | `/api/v1/check-in`                    | STAFF/ADMIN; token                                                 | 200 verified booking transition/idempotent duplicate result; invalid/expired token rejected |

BookingDto includes id, userId, resourceId, startsAt, endsAt, status, nullable checkedInAt/actualEndAt, createdAt and nested resource/location. Statuses are CONFIRMED, CHECKED_IN, COMPLETED and CANCELLED. Tokens must not appear in URLs/logs/public screenshots.

## Accounts

| Method | Full route          | Access and input               | Response / status                                                                   |
| ------ | ------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| GET    | `/api/v1/users`     | ADMIN; page, pageSize, search  | 200 page; each item explicitly id, name, displayName, email, role, active; no-store |
| PATCH  | `/api/v1/users/:id` | ADMIN; role and/or active only | 200 `{id,role,active}`; invalid 400, missing 404, last active admin 409; no-store   |

Account mutations recheck current actor role/version under the shared administrative lock. Role/status changes revoke existing access through authVersion rather than trusting stale JWT role claims.

## Health and Rust boundary

| Method | Full route             | Access and input | Response / status                                         |
| ------ | ---------------------- | ---------------- | --------------------------------------------------------- |
| GET    | `/api/v1/health/live`  | Public           | 200 API liveness                                          |
| GET    | `/api/v1/health/ready` | Public           | 200 only after real database readiness, otherwise failure |

Rust is a separate service: GET `/health/live`, WebSocket `/ws`, authenticated internal POST `/internal/events`. It is not under Nest's `/api/v1` prefix. Invalidations use the shared versioned JSON event schema and contain no member/booking PII. See [logic](logic-flow.md) and [verification](verification.md).
