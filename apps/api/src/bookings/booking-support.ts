import type { BookingDto } from "../../../../packages/contracts/dist/index.js";
import type { Prisma } from "../generated/prisma/client.js";
import { enqueueResourceEvent } from "../events/resource-events.js";

export type Tx = Prisma.TransactionClient;
export type Actor = {
  id: string;
  role: "MEMBER" | "STAFF" | "ADMIN";
  authVersion: number;
};

export const bookingInclude = {
  resource: { include: { location: true } },
} as const;
export type BookingRecord = Prisma.BookingGetPayload<{
  include: typeof bookingInclude;
}>;

/** Locks the resource row. Returns false if it does not exist. */
export async function lockResource(
  tx: Tx,
  resourceId: string,
): Promise<boolean> {
  const resource = await tx.resource.findUnique({
    where: { id: resourceId },
    select: { locationId: true },
  });
  if (!resource) return false;
  await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${resource.locationId}::uuid FOR UPDATE`;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Resource" WHERE id = ${resourceId}::uuid FOR UPDATE`;
  return rows.length === 1;
}

/**
 * The real clock. now() / transaction_timestamp() are frozen at transaction start, so after
 * waiting for a lock they would be stale; clock_timestamp() is read after the lock is held.
 */
export async function databaseNow(tx: Tx): Promise<Date> {
  const rows = await tx.$queryRaw<
    { now: Date }[]
  >`SELECT clock_timestamp() AS now`;
  return rows[0].now;
}

/**
 * Lock order is ALWAYS account, location, resource, then booking. A single order for every mutation
 * (create, cancel, check-in, check-out) prevents deadlocks between them. The booking is
 * re-read after the locks, so decisions use the latest committed state.
 */
export async function lockBooking(
  tx: Tx,
  bookingId: string,
): Promise<BookingRecord | null> {
  const probe = await tx.booking.findUnique({
    where: { id: bookingId },
    select: { resourceId: true },
  });
  if (!probe) return null;
  await lockResource(tx, probe.resourceId);
  await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
  return tx.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
}

/** Bumps the resource version and queues the non-personal event, in the caller's transaction. */
export async function publishResourceChange(
  tx: Tx,
  resourceId: string,
): Promise<void> {
  const resource = await tx.resource.update({
    where: { id: resourceId },
    data: { version: { increment: 1 } },
    select: { version: true, locationId: true },
  });
  await enqueueResourceEvent(tx, {
    resourceId,
    locationId: resource.locationId,
    resourceVersion: resource.version,
  });
}

export function canSee(actor: Actor, booking: { userId: string }): boolean {
  return actor.role !== "MEMBER" || booking.userId === actor.id;
}

export function toBookingDto(b: BookingRecord): BookingDto {
  return {
    id: b.id,
    resourceId: b.resourceId,
    userId: b.userId,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    status: b.status,
    checkedInAt: b.checkedInAt?.toISOString() ?? null,
    actualEndAt: b.actualEndAt?.toISOString() ?? null,
    resource: {
      id: b.resource.id,
      locationId: b.resource.locationId,
      name: b.resource.name,
      type: b.resource.type,
      capacity: b.resource.capacity,
      amenities: b.resource.amenities,
      status: b.resource.status,
      version: b.resource.version,
      location: {
        id: b.resource.location.id,
        name: b.resource.location.name,
        timezone: b.resource.location.timezone,
        active: b.resource.location.active,
      },
    },
  };
}
