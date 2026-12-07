import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { hashPassword } from "./auth/password.js";
import { PrismaService } from "./prisma/prisma.service.js";
import { enqueueResourceEvent } from "./events/resource-events.js";

export const DEMO_LOCATION = "00000000-0000-4000-8000-00000000a001";
export const DEMO_USERS = [
  { name: "Demo Member", email: "demo-member@example.test", role: "MEMBER" },
  { name: "Demo Staff", email: "demo-staff@example.test", role: "STAFF" },
  { name: "Demo Admin", email: "demo-admin@example.test", role: "ADMIN" },
] as const;
const spaces = [
  {
    n: 1,
    name: "Demo Desk 1",
    type: "DESK",
    capacity: 1,
    amenities: ["Power", "Wi-Fi"],
  },
  {
    n: 2,
    name: "Demo Desk 2",
    type: "DESK",
    capacity: 1,
    amenities: ["Power", "Wi-Fi"],
  },
  {
    n: 3,
    name: "Demo Desk 3",
    type: "DESK",
    capacity: 1,
    amenities: ["Power", "Wi-Fi", "Monitor"],
  },
  {
    n: 4,
    name: "Demo Desk 4",
    type: "DESK",
    capacity: 1,
    amenities: ["Power", "Wi-Fi", "Monitor"],
  },
  {
    n: 5,
    name: "Demo Meeting Room A",
    type: "MEETING_ROOM",
    capacity: 6,
    amenities: ["Whiteboard", "Projector", "Wi-Fi"],
  },
  {
    n: 6,
    name: "Demo Meeting Room B",
    type: "MEETING_ROOM",
    capacity: 10,
    amenities: ["Whiteboard", "Display", "Wi-Fi"],
  },
  {
    n: 7,
    name: "Demo Training Seat 1",
    type: "TRAINING_SEAT",
    capacity: 1,
    amenities: ["Power", "Wi-Fi"],
  },
  {
    n: 8,
    name: "Demo Training Seat 2",
    type: "TRAINING_SEAT",
    capacity: 1,
    amenities: ["Power", "Wi-Fi"],
  },
] as const;
const resourceId = (n: number) =>
  "00000000-0000-4000-8000-00000000b" + String(n).padStart(3, "0");
export function assertDemoAccount(
  existing: { role: string; active: boolean } | null,
  role: string,
) {
  if (existing && (existing.role !== role || !existing.active))
    throw new Error(
      "Demo identity exists with unexpected role/status; refusing to promote or overwrite it",
    );
}

export async function seedDemo(db: PrismaService, password: string) {
  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 1024)
    throw new Error(
      "DEMO_PASSWORD must have at least 12 characters and at most 1024 UTF-8 bytes",
    );
  const passwordHash = await hashPassword(password);
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(724031)`;
      for (const u of DEMO_USERS)
        assertDemoAccount(
          await tx.user.findUnique({
            where: { email: u.email },
            select: { role: true, active: true },
          }),
          u.role,
        );
      const venue = await tx.location.findUnique({
        where: { id: DEMO_LOCATION },
      });
      if (venue && venue.name !== "Buntu Commons Nairobi — Demo")
        throw new Error(
          "Demo venue identifier is already in use; refusing to overwrite it",
        );
      await tx.location.upsert({
        where: { id: DEMO_LOCATION },
        update: {},
        create: {
          id: DEMO_LOCATION,
          name: "Buntu Commons Nairobi — Demo",
          timezone: "Africa/Nairobi",
        },
      });
      for (const u of DEMO_USERS)
        await tx.user.upsert({
          where: { email: u.email },
          update: {},
          create: { ...u, passwordHash },
        });
      for (const r of spaces) {
        const id = resourceId(r.n),
          existing = await tx.resource.findUnique({ where: { id } });
        if (
          existing &&
          (existing.locationId !== DEMO_LOCATION || existing.name !== r.name)
        )
          throw new Error("Demo resource identifier is already in use");
        if (!existing) {
          await tx.resource.create({
            data: {
              id,
              locationId: DEMO_LOCATION,
              name: r.name,
              type: r.type,
              capacity: r.capacity,
              amenities: [...r.amenities],
              version: 1,
            },
          });
          await enqueueResourceEvent(tx, {
            resourceId: id,
            locationId: DEMO_LOCATION,
            resourceVersion: 1,
          });
        }
      }
      const member = await tx.user.findUniqueOrThrow({
        where: { email: DEMO_USERS[0].email },
      });
      const [{ now }] = await tx.$queryRaw<
        { now: Date }[]
      >`SELECT clock_timestamp() AS now`;
      for (const spec of [
        {
          id: "00000000-0000-4000-8000-00000000c001",
          n: 1,
          start: -5,
          end: 55,
          status: "CHECKED_IN" as const,
        },
        {
          id: "00000000-0000-4000-8000-00000000c002",
          n: 5,
          start: 5,
          end: 65,
          status: "CONFIRMED" as const,
        },
      ]) {
        const previous = await tx.booking.findUnique({
          where: { id: spec.id },
        });
        if (
          previous &&
          (previous.userId !== member.id ||
            previous.resourceId !== resourceId(spec.n))
        )
          throw new Error("Demo booking identifier is already in use");
        if (!previous) {
          await tx.booking.create({
            data: {
              id: spec.id,
              userId: member.id,
              resourceId: resourceId(spec.n),
              startsAt: new Date(+now + spec.start * 60000),
              endsAt: new Date(+now + spec.end * 60000),
              status: spec.status,
              ...(spec.status === "CHECKED_IN" ? { checkedInAt: now } : {}),
            },
          });
          const r = await tx.resource.update({
            where: { id: resourceId(spec.n) },
            data: { version: { increment: 1 } },
          });
          await enqueueResourceEvent(tx, {
            resourceId: r.id,
            locationId: r.locationId,
            resourceVersion: r.version,
          });
        }
      }
      return {
        users: DEMO_USERS.length,
        resources: spaces.length,
        bookings: 2,
        locationId: DEMO_LOCATION,
      };
    },
    { maxWait: 15000, timeout: 60000 },
  );
}
async function main() {
  if (
    process.env.SEED_DEMO_DATA !== "true" ||
    process.env.CONFIRM_DEVELOPMENT_DATABASE !== "true"
  )
    throw new Error(
      "Explicit demo seed and development-target confirmation are required",
    );
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("DEMO_PASSWORD is required");
  const db = new PrismaService();
  try {
    await db.$connect();
    console.log(
      "Synthetic demo seed:",
      JSON.stringify(await seedDemo(db, password)),
    );
  } finally {
    await db.$disconnect();
  }
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
)
  main().catch(() => {
    console.error(
      "Demo seed failed. Check explicit confirmation, password policy and identity collisions; no credentials are printed.",
    );
    process.exitCode = 1;
  });
