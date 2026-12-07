const { test } = require("node:test");
const assert = require("node:assert/strict");
const resourceId = "00000000-0000-4000-8000-000000000001",
  locationId = "00000000-0000-4000-8000-000000000002";
test("booking resource lock serializes with location deactivation using location-before-resource order", async () => {
  const { lockResource } = await import("../dist/bookings/booking-support.js");
  const queries = [];
  const tx = {
    resource: { findUnique: async () => ({ locationId }) },
    $queryRaw: async (strings) => {
      queries.push(strings.join("?"));
      return [{ id: resourceId }];
    },
  };
  assert.equal(await lockResource(tx, resourceId), true);
  assert.match(queries[0], /FROM "Location"/);
  assert.match(queries[1], /FROM "Resource"/);
});
test("revoked account cannot create a booking after guard evaluation", async () => {
  const { BookingsService } =
    await import("../dist/bookings/bookings.service.js");
  let inserted = false;
  const now = new Date();
  const r = {
    id: resourceId,
    locationId,
    name: "Fixture desk",
    type: "DESK",
    capacity: 1,
    amenities: [],
    status: "ACTIVE",
    version: 1,
    location: {
      id: locationId,
      name: "Fixture venue",
      timezone: "UTC",
      active: true,
    },
  };
  const actor = {
    id: "00000000-0000-4000-8000-000000000003",
    role: "MEMBER",
    authVersion: 0,
  };
  const tx = {
    user: { findUnique: async () => ({ ...actor, active: false }) },
    $queryRaw: async (strings) =>
      strings.join("").includes("clock_timestamp")
        ? [{ now }]
        : [{ id: resourceId }],
    resource: {
      findUnique: async () => ({ locationId }),
      findUniqueOrThrow: async () => r,
      update: async () => r,
    },
    booking: {
      create: async ({ data }) => {
        inserted = true;
        return {
          id: resourceId,
          ...data,
          status: "CONFIRMED",
          resource: r,
          checkedInAt: null,
          actualEndAt: null,
        };
      },
    },
    outboxEvent: { create: async () => ({}) },
  };
  const service = new BookingsService({ $transaction: (fn) => fn(tx) });
  await assert.rejects(
    () =>
      service.create(actor, {
        resourceId,
        startsAt: new Date(+now + 60000).toISOString(),
        endsAt: new Date(+now + 120000).toISOString(),
      }),
    /Forbidden/,
  );
  assert.equal(inserted, false);
});
