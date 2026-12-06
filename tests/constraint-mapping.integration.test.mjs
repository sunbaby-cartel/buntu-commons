import "./test-environment.mjs";
import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../apps/api/dist/prisma/prisma.service.js";
import { Errors } from "../apps/api/dist/common/errors.js";
test("actual Prisma exclusion error becomes safe HTTP 409", async () => {
  const db = new PrismaService();
  let user, location, resource;
  try {
    user = await db.user.create({
      data: {
        name: "Constraint test",
        email: randomUUID() + "@example.test",
        passwordHash: "not-a-login",
      },
    });
    location = await db.location.create({
      data: { name: "Constraint fixture", timezone: "UTC" },
    });
    resource = await db.resource.create({
      data: {
        locationId: location.id,
        name: "Constraint desk",
        type: "DESK",
        amenities: [],
      },
    });
    const data = {
      userId: user.id,
      resourceId: resource.id,
      startsAt: new Date("2027-01-01T10:00:00Z"),
      endsAt: new Date("2027-01-01T11:00:00Z"),
    };
    await db.booking.create({ data });
    let failure;
    try {
      await db.booking.create({ data });
    } catch (e) {
      failure = e;
    }
    assert.ok(failure);
    let status, body;
    new Errors().catch(failure, {
      switchToHttp: () => ({
        getResponse: () => ({
          status(n) {
            status = n;
            return this;
          },
          json(b) {
            body = b;
          },
        }),
      }),
    });
    if (status !== 409)
      console.log("Structured error metadata:", JSON.stringify(failure.meta));
    assert.equal(status, 409);
    assert.ok(!JSON.stringify(body).includes("INSERT"));
  } finally {
    if (resource) {
      await db.booking.deleteMany({ where: { resourceId: resource.id } });
      await db.resource.delete({ where: { id: resource.id } });
    }
    if (location) await db.location.delete({ where: { id: location.id } });
    if (user) await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});
