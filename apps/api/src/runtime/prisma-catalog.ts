import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { LocationStore } from "../locations/locations.controller.js";
import type { ResourceStore } from "../resources/resources.controller.js";
import { enqueueResourceEvent } from "../events/resource-events.js";
import {
  currentActor,
  runtimeAudit,
  type RuntimeActor,
  type RuntimeTx,
} from "./prisma-accounts.js";

type PageQuery = { page: number; pageSize: number; search?: string };
type AvailabilityQuery = PageQuery & {
  locationId?: string;
  type?: "DESK" | "MEETING_ROOM" | "TRAINING_SEAT";
  amenity?: string;
  startsAt?: string;
  endsAt?: string;
};
type ResourceRecord = Prisma.ResourceGetPayload<{
  include: { location: true };
}>;
function resource(r: ResourceRecord) {
  return {
    id: r.id,
    locationId: r.locationId,
    name: r.name,
    type: r.type,
    capacity: r.capacity,
    amenities: r.amenities,
    status: r.status,
    version: r.version,
    location: {
      id: r.location.id,
      name: r.location.name,
      timezone: r.location.timezone,
      active: r.location.active,
    },
  };
}
async function locationLock(tx: RuntimeTx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${id}::uuid FOR UPDATE`;
}
async function resourceLock(tx: RuntimeTx, id: string) {
  const r = await tx.resource.findUnique({
    where: { id },
    select: { locationId: true },
  });
  if (!r) return false;
  await locationLock(tx, r.locationId);
  await tx.$queryRaw`SELECT id FROM "Resource" WHERE id=${id}::uuid FOR UPDATE`;
  return true;
}
async function notify(tx: RuntimeTx, id: string) {
  const r = await tx.resource.update({
    where: { id },
    data: { version: { increment: 1 } },
  });
  await enqueueResourceEvent(tx, {
    resourceId: id,
    locationId: r.locationId,
    resourceVersion: r.version,
  });
}
function filters(q: AvailabilityQuery): Prisma.ResourceWhereInput {
  return {
    ...(q.search ? { name: { contains: q.search, mode: "insensitive" } } : {}),
    ...(q.locationId ? { locationId: q.locationId } : {}),
    ...(q.type ? { type: q.type } : {}),
    ...(q.amenity ? { amenities: { has: q.amenity } } : {}),
  };
}

@Injectable()
export class PrismaLocations implements LocationStore {
  constructor(private readonly db: PrismaService) {}
  async list(q: PageQuery) {
    const where = q.search
      ? { name: { contains: q.search, mode: "insensitive" as const } }
      : {};
    const [items, total] = await Promise.all([
      this.db.location.findMany({
        where,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      this.db.location.count({ where }),
    ]);
    return { items, total };
  }
  find(id: string) {
    return this.db.location.findUnique({ where: { id } });
  }
  async create(actor: RuntimeActor, input: { name: string; timezone: string }) {
    return this.db.$transaction(async (tx) => {
      if (!(await currentActor(tx, actor, true)))
        return { kind: "forbidden" as const };
      const location = await tx.location.create({ data: input });
      await runtimeAudit(tx, actor.id, location.id, "location.created");
      return { kind: "ok" as const, location };
    });
  }
  async update(
    actor: RuntimeActor,
    id: string,
    input: { name?: string; timezone?: string; active?: boolean },
  ) {
    return this.db.$transaction(async (tx) => {
      if (!(await currentActor(tx, actor, true)))
        return { kind: "forbidden" as const };
      await locationLock(tx, id);
      if (!(await tx.location.findUnique({ where: { id } })))
        return { kind: "not-found" as const };
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Resource" WHERE "locationId"=${id}::uuid ORDER BY id FOR UPDATE`;
      const location = await tx.location.update({ where: { id }, data: input });
      for (const r of rows) await notify(tx, r.id);
      await runtimeAudit(tx, actor.id, id, "location.updated");
      return { kind: "ok" as const, location };
    });
  }
}

@Injectable()
export class PrismaResources implements ResourceStore {
  constructor(private readonly db: PrismaService) {}
  async list(q: PageQuery) {
    const where = filters(q);
    const [items, total] = await Promise.all([
      this.db.resource.findMany({
        where,
        include: { location: true },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      this.db.resource.count({ where }),
    ]);
    return { items: items.map(resource), total };
  }
  async find(id: string) {
    const r = await this.db.resource.findUnique({
      where: { id },
      include: { location: true },
    });
    return r ? resource(r) : null;
  }
  async availability(q: AvailabilityQuery) {
    const [{ now }] = await this.db.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`;
    const starts = q.startsAt ? new Date(q.startsAt) : now,
      ends = q.endsAt ? new Date(q.endsAt) : new Date(now.getTime() + 1);
    const where: Prisma.ResourceWhereInput = {
      ...filters(q),
      status: { not: "ARCHIVED" },
    };
    const [rows, total] = await Promise.all([
      this.db.resource.findMany({
        where,
        include: {
          location: true,
          bookings: {
            where: {
              status: { in: ["CONFIRMED", "CHECKED_IN"] },
              endsAt: { gt: starts },
            },
            orderBy: [{ startsAt: "asc" }, { id: "asc" }],
          },
        },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      this.db.resource.count({ where }),
    ]);
    const items = rows.map((r) => {
      const active = r.bookings.find(
        (b) => b.startsAt < ends && b.endsAt > starts,
      );
      const status =
        !r.location.active || r.status !== "ACTIVE"
          ? ("OUT_OF_SERVICE" as const)
          : active
            ? active.status === "CHECKED_IN"
              ? ("CHECKED_IN" as const)
              : ("RESERVED" as const)
            : ("AVAILABLE" as const);
      const changes = r.bookings
        .flatMap((b) => [b.startsAt, b.endsAt])
        .filter((d) => d > now)
        .sort((a, b) => a.getTime() - b.getTime());
      return {
        resource: resource(r),
        status,
        nextChangeAt: changes[0]?.toISOString() ?? null,
      };
    });
    return { items, total };
  }
  async create(
    actor: RuntimeActor,
    input: {
      locationId: string;
      name: string;
      type: "DESK" | "MEETING_ROOM" | "TRAINING_SEAT";
      capacity: number;
      amenities: string[];
    },
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        if (!(await currentActor(tx, actor, true)))
          return { kind: "forbidden" as const };
        await locationLock(tx, input.locationId);
        const l = await tx.location.findUnique({
          where: { id: input.locationId },
        });
        if (!l) return { kind: "not-found" as const };
        if (!l.active) return { kind: "conflict" as const };
        const r = await tx.resource.create({
          data: { ...input, version: 1 },
          include: { location: true },
        });
        await enqueueResourceEvent(tx, {
          resourceId: r.id,
          locationId: r.locationId,
          resourceVersion: r.version,
        });
        await runtimeAudit(tx, actor.id, r.id, "resource.created");
        return { kind: "ok" as const, resource: resource(r) };
      });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002")
        return { kind: "conflict" as const };
      throw e;
    }
  }
  async update(
    actor: RuntimeActor,
    id: string,
    input: {
      name?: string;
      capacity?: number;
      amenities?: string[];
      status?: "ACTIVE" | "OUT_OF_SERVICE" | "ARCHIVED";
    },
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        if (!(await currentActor(tx, actor, true)))
          return { kind: "forbidden" as const };
        if (!(await resourceLock(tx, id)))
          return { kind: "not-found" as const };
        const r = await tx.resource.update({
          where: { id },
          data: { ...input, version: { increment: 1 } },
          include: { location: true },
        });
        await enqueueResourceEvent(tx, {
          resourceId: r.id,
          locationId: r.locationId,
          resourceVersion: r.version,
        });
        await runtimeAudit(tx, actor.id, id, "resource.updated");
        return { kind: "ok" as const, resource: resource(r) };
      });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002")
        return { kind: "conflict" as const };
      throw e;
    }
  }
}
