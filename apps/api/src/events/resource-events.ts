import { randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";

/**
 * Proposed helper (Kennedy owns the event contract, so agree this with him).
 * Call it INSIDE the same transaction as the business change, so the event exists
 * if and only if the change committed. The payload is non-personal by design.
 */
export async function enqueueResourceEvent(
  tx: Prisma.TransactionClient,
  event: { resourceId: string; locationId: string; resourceVersion: number },
): Promise<void> {
  const id = randomUUID();
  await tx.outboxEvent.create({
    data: {
      id,
      payload: {
        eventId: id,
        schemaVersion: 1,
        resourceId: event.resourceId,
        locationId: event.locationId,
        occurredAt: new Date().toISOString(),
        resourceVersion: event.resourceVersion,
      },
    },
  });
}
