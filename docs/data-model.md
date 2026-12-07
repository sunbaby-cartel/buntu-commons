# Persisted data model

Source: `apps/api/prisma/schema.prisma` plus the active runtime migration lineage. All instant columns use timestamptz; runtime sessions are UTC. `AccountRole` maps to the existing PostgreSQL `Role` enum.

```mermaid
erDiagram
 User ||--o{ Booking : owns
 Location ||--o{ Resource : contains
 Resource ||--o{ Booking : reserves
 Booking ||--o{ CheckInToken : has
```

WsTicket, OutboxEvent and RuntimeAudit are infrastructure models. Audit actor/target IDs and ticket userId are logical identifiers, not Prisma-declared foreign-key relationships. Existing legacy audit/unrelated tables are preserved, not claimed as current runtime models.

## User

| Field          | Prisma/native type | Nullable | Keys / defaults / mapping                       |
| -------------- | ------------------ | -------- | ----------------------------------------------- |
| `id`           | `String`           | no       | `@id @default(uuid()) @db.Uuid`                 |
| `name`         | `String`           | no       | ``                                              |
| `email`        | `String`           | no       | `@unique`                                       |
| `passwordHash` | `String`           | no       | ``                                              |
| `role`         | `AccountRole`      | no       | `@default(MEMBER)`                              |
| `active`       | `Boolean`          | no       | `@default(true)`                                |
| `authVersion`  | `Int`              | no       | `@default(0)`                                   |
| `createdAt`    | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)`            |
| `updatedAt`    | `DateTime`         | no       | `@default(now()) @updatedAt @db.Timestamptz(3)` |

## Location

| Field       | Prisma/native type | Nullable | Keys / defaults / mapping                       |
| ----------- | ------------------ | -------- | ----------------------------------------------- |
| `id`        | `String`           | no       | `@id @default(uuid()) @db.Uuid`                 |
| `name`      | `String`           | no       | ``                                              |
| `timezone`  | `String`           | no       | ``                                              |
| `active`    | `Boolean`          | no       | `@default(true)`                                |
| `createdAt` | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)`            |
| `updatedAt` | `DateTime`         | no       | `@default(now()) @updatedAt @db.Timestamptz(3)` |

## Resource

| Field        | Prisma/native type | Nullable | Keys / defaults / mapping                       |
| ------------ | ------------------ | -------- | ----------------------------------------------- |
| `id`         | `String`           | no       | `@id @default(uuid()) @db.Uuid`                 |
| `locationId` | `String`           | no       | `@db.Uuid`                                      |
| `name`       | `String`           | no       | ``                                              |
| `type`       | `ResourceType`     | no       | ``                                              |
| `capacity`   | `Int`              | no       | `@default(1)`                                   |
| `amenities`  | `String[]`         | no       | ``                                              |
| `status`     | `ResourceStatus`   | no       | `@default(ACTIVE)`                              |
| `version`    | `Int`              | no       | `@default(0)`                                   |
| `createdAt`  | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)`            |
| `updatedAt`  | `DateTime`         | no       | `@default(now()) @updatedAt @db.Timestamptz(3)` |

Model attributes: `@@index([locationId])`, `@@unique([locationId, name])`.

## Booking

| Field         | Prisma/native type | Nullable | Keys / defaults / mapping                       |
| ------------- | ------------------ | -------- | ----------------------------------------------- |
| `id`          | `String`           | no       | `@id @default(uuid()) @db.Uuid`                 |
| `userId`      | `String`           | no       | `@db.Uuid`                                      |
| `resourceId`  | `String`           | no       | `@db.Uuid`                                      |
| `startsAt`    | `DateTime`         | no       | `@db.Timestamptz(3)`                            |
| `endsAt`      | `DateTime`         | no       | `@db.Timestamptz(3)`                            |
| `status`      | `BookingStatus`    | no       | `@default(CONFIRMED)`                           |
| `checkedInAt` | `DateTime?`        | yes      | `@db.Timestamptz(3)`                            |
| `actualEndAt` | `DateTime?`        | yes      | `@db.Timestamptz(3)`                            |
| `createdAt`   | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)`            |
| `updatedAt`   | `DateTime`         | no       | `@default(now()) @updatedAt @db.Timestamptz(3)` |

Model attributes: `@@index([userId, startsAt])`, `@@index([resourceId, startsAt])`.

## CheckInToken

| Field       | Prisma/native type | Nullable | Keys / defaults / mapping               |
| ----------- | ------------------ | -------- | --------------------------------------- |
| `id`        | `String`           | no       | `@unique @default(uuid()) @db.Uuid`     |
| `bookingId` | `String`           | no       | `@db.Uuid`                              |
| `tokenHash` | `String`           | no       | `@id @map("hash")`                      |
| `expiresAt` | `DateTime`         | no       | `@db.Timestamptz(3)`                    |
| `usedAt`    | `DateTime?`        | yes      | `@map("consumedAt") @db.Timestamptz(3)` |
| `revoked`   | `Boolean`          | no       | `@default(false)`                       |
| `createdAt` | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)`    |

Model attributes: `@@index([bookingId])`.

## OutboxEvent

| Field           | Prisma/native type | Nullable | Keys / defaults / mapping            |
| --------------- | ------------------ | -------- | ------------------------------------ |
| `id`            | `String`           | no       | `@id @default(uuid()) @db.Uuid`      |
| `payload`       | `Json`             | no       | ``                                   |
| `attempts`      | `Int`              | no       | `@default(0)`                        |
| `nextAttemptAt` | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)` |
| `deliveredAt`   | `DateTime?`        | yes      | `@db.Timestamptz(3)`                 |
| `lastError`     | `String?`          | yes      | ``                                   |
| `createdAt`     | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)` |

Model attributes: `@@index([deliveredAt, nextAttemptAt])`.

## WsTicket

| Field         | Prisma/native type | Nullable | Keys / defaults / mapping |
| ------------- | ------------------ | -------- | ------------------------- |
| `hash`        | `String`           | no       | `@id`                     |
| `userId`      | `String`           | no       | `@db.Uuid`                |
| `authVersion` | `Int`              | no       | `@default(0)`             |
| `expiresAt`   | `DateTime`         | no       | `@db.Timestamptz(3)`      |
| `consumedAt`  | `DateTime?`        | yes      | `@db.Timestamptz(3)`      |

## RuntimeAudit

| Field       | Prisma/native type | Nullable | Keys / defaults / mapping            |
| ----------- | ------------------ | -------- | ------------------------------------ |
| `id`        | `String`           | no       | `@id @default(uuid()) @db.Uuid`      |
| `actorId`   | `String`           | no       | `@db.Uuid`                           |
| `targetId`  | `String`           | no       | `@db.Uuid`                           |
| `action`    | `String`           | no       | ``                                   |
| `metadata`  | `Json`             | no       | `@default("{}")`                     |
| `createdAt` | `DateTime`         | no       | `@default(now()) @db.Timestamptz(3)` |

Model attributes: `@@map("BuntuRuntimeAudit")`.

## SQL-managed infrastructure

`auth_rate_limits` is deliberately accessed through the team's SQL limiter store: `bucket_key text PRIMARY KEY` (64 lowercase hexadecimal characters), `hit_count integer NOT NULL CHECK > 0`, `expires_at timestamptz NOT NULL`. Buckets contain keyed hashes, not raw emails/IP addresses. It is created by the reviewed additive migration, not by applying draft proposal files.

## Integrity and migration decisions

- Booking references User/Resource; Resource references Location; token references Booking. Declared deletion behavior is RESTRICT, not cascade deletion of booking history.
- Active booking exclusion uses half-open `[startsAt, endsAt)` ranges and a partial GiST exclusion for CONFIRMED/CHECKED_IN. Adjacent intervals are allowed; ends must follow starts. The 12-hour maximum is enforced by the API.
- Resource names are unique within a location; user emails are unique. Lifecycle changes enqueue versioned non-personal events transactionally.
- CheckInToken.tokenHash maps to the already deployed `hash` primary key; usedAt maps to `consumedAt`. The bridge adds a unique UUID id while retaining the old revoked boolean. No destructive rename/reset is required.
- RuntimeAudit maps to `BuntuRuntimeAudit`; it does not silently repurpose the original audit table.
- `@default(uuid())` and `@updatedAt` describe client behavior; reviewed SQL remains the authority for physical deployment. Do not run schema push/reset against the shared project.

[Safe migration operation](setup.md) · [Logic and lock ordering](logic-flow.md).
