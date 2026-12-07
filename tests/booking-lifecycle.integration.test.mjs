import "./test-environment.mjs";
import "reflect-metadata";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { PrismaService } from "../apps/api/dist/prisma/prisma.service.js";
import { BookingsService } from "../apps/api/dist/bookings/bookings.service.js";
import { CheckInService } from "../apps/api/dist/check-in/check-in.service.js";

const db = new PrismaService();
const bookings = new BookingsService(db);
const checkIns = new CheckInService(db);
const minute = 60_000;
const at = (m) => new Date(Date.now() + m * minute).toISOString();
const status = (e) => (typeof e?.getStatus === "function" ? e.getStatus() : null);
const conflict = (e) => status(e) === 409;

let member, member2, staff, location, deskA, deskB;
const asActor = (u) => ({ id: u.id, role: u.role });

before(async () => {
  await db.$connect();
  const mk = (role) => db.user.create({ data: { name: role + " test", email: randomUUID() + "@example.test", passwordHash: "not-a-login", role } });
  [member, member2, staff] = [await mk("MEMBER"), await mk("MEMBER"), await mk("STAFF")];
  location = await db.location.create({ data: { name: "Lifecycle fixture", timezone: "UTC" } });
  const mkResource = (name) => db.resource.create({ data: { locationId: location.id, name, type: "DESK", amenities: [] } });
  [deskA, deskB] = [await mkResource("Lifecycle A"), await mkResource("Lifecycle B")];
});

after(async () => {
  const ids = [deskA?.id, deskB?.id].filter(Boolean);
  for (const id of ids) {
    await db.$executeRaw`DELETE FROM "OutboxEvent" WHERE payload->>'resourceId' = ${id}`;
    await db.booking.deleteMany({ where: { resourceId: id } });
    await db.resource.delete({ where: { id } });
  }
  if (location) await db.location.delete({ where: { id: location.id } });
  await db.user.deleteMany({ where: { id: { in: [member?.id, member2?.id, staff?.id].filter(Boolean) } } });
  await db.$disconnect();
});

test("two simultaneous conflicting reservations: exactly one succeeds", async () => {
  const input = { resourceId: deskA.id, startsAt: at(120), endsAt: at(180) };
  const results = await Promise.allSettled([
    bookings.create(asActor(member), input),
    bookings.create(asActor(member2), input),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const failed = results.find((r) => r.status === "rejected");
  assert.ok(conflict(failed.reason), "loser must get a 409");
  const confirmed = await db.booking.count({ where: { resourceId: deskA.id, status: "CONFIRMED" } });
  assert.equal(confirmed, 1);
});

test("adjacent reservation is allowed; past start and reversed times are rejected", async () => {
  const adjacent = await bookings.create(asActor(member), { resourceId: deskA.id, startsAt: at(180), endsAt: at(240) });
  assert.equal(adjacent.status, "CONFIRMED");
  await assert.rejects(bookings.create(asActor(member), { resourceId: deskA.id, startsAt: at(-30), endsAt: at(30) }), (e) => status(e) === 400);
  await assert.rejects(bookings.create(asActor(member), { resourceId: deskA.id, startsAt: at(300), endsAt: at(240) }), (e) => status(e) === 400);
});

test("token rotation, duplicate scan, early checkout releases the rest of the interval", async () => {
  const b = await bookings.create(asActor(member), { resourceId: deskB.id, startsAt: at(10), endsAt: at(70) });
  const first = await checkIns.issueToken(asActor(member), b.id);
  const second = await checkIns.issueToken(asActor(member), b.id); // rotation revokes the first
  await assert.rejects(checkIns.checkIn(asActor(staff), first.token), conflict);

  const scan = await checkIns.checkIn(asActor(staff), second.token);
  assert.equal(scan.alreadyCheckedIn, false);
  assert.equal(scan.booking.status, "CHECKED_IN");
  const eventsBefore = await db.outboxEvent.count({ where: { payload: { path: ["resourceId"], equals: deskB.id } } });
  const duplicate = await checkIns.checkIn(asActor(staff), second.token);
  assert.equal(duplicate.alreadyCheckedIn, true);
  assert.equal(duplicate.booking.checkedInAt, scan.booking.checkedInAt);
  const eventsAfter = await db.outboxEvent.count({ where: { payload: { path: ["resourceId"], equals: deskB.id } } });
  assert.equal(eventsAfter, eventsBefore, "a duplicate scan must not create another transition or event");

  // Still blocked while checked in...
  await assert.rejects(bookings.create(asActor(member2), { resourceId: deskB.id, startsAt: at(30), endsAt: at(60) }), conflict);
  // ...and released as soon as staff check out early.
  const out = await bookings.checkOut(asActor(staff), b.id);
  assert.equal(out.status, "COMPLETED");
  assert.ok(out.actualEndAt);
  const reuse = await bookings.create(asActor(member2), { resourceId: deskB.id, startsAt: at(30), endsAt: at(60) });
  assert.equal(reuse.status, "CONFIRMED");
});

test("expired token is rejected; cancelling revokes tokens and frees the slot", async () => {
  const b = await bookings.create(asActor(member), { resourceId: deskB.id, startsAt: at(5), endsAt: at(25) });
  const expired = "expired-" + randomUUID();
  await db.checkInToken.create({ data: { bookingId: b.id, tokenHash: createHash("sha256").update(expired).digest("hex"), expiresAt: new Date(Date.now() - minute) } });
  await assert.rejects(checkIns.checkIn(asActor(staff), expired), conflict);
  await assert.rejects(checkIns.checkIn(asActor(staff), "unknown-" + randomUUID()), (e) => status(e) === 404);

  const live = await checkIns.issueToken(asActor(member), b.id);
  const cancelled = await bookings.cancel(asActor(member), b.id);
  assert.equal(cancelled.status, "CANCELLED");
  await assert.rejects(checkIns.checkIn(asActor(staff), live.token), conflict);
  const again = await bookings.create(asActor(member2), { resourceId: deskB.id, startsAt: at(5), endsAt: at(25) });
  assert.equal(again.status, "CONFIRMED");
});

test("members cannot see or cancel other members' bookings; token issuing needs the window", async () => {
  const mine = await bookings.create(asActor(member), { resourceId: deskA.id, startsAt: at(600), endsAt: at(660) });
  await assert.rejects(bookings.get(asActor(member2), mine.id), (e) => status(e) === 404);
  await assert.rejects(bookings.cancel(asActor(member2), mine.id), (e) => status(e) === 404);
  await assert.rejects(checkIns.issueToken(asActor(member), mine.id), conflict); // window not open yet
  const page = await bookings.list(asActor(member2), 1, 50);
  assert.ok(page.items.every((x) => x.userId === member2.id));
});

test("each mutation queues a non-personal outbox event with an increasing resource version", async () => {
  const rows = await db.outboxEvent.findMany({ where: { payload: { path: ["resourceId"], equals: deskB.id } } });
  assert.ok(rows.length >= 5);
  const versions = rows.map((r) => r.payload.resourceVersion);
  assert.equal(new Set(versions).size, versions.length, "versions must be unique");
  for (const r of rows) assert.equal(JSON.stringify(r.payload).includes(member.id), false);
});
