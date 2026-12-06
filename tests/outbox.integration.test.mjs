import "./test-environment.mjs";
import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../apps/api/dist/prisma/prisma.service.js";
import { OutboxWorker } from "../apps/api/dist/events/outbox.worker.js";
test("durable outbox retries failed event with same ID and acknowledges success", async () => {
  const db = new PrismaService();
  await db.$connect();
  const server = createServer((req, res) => {
    res.writeHead(mode);
    res.end("{}");
  });
  let mode = 500;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.REALTIME_URL = "http://127.0.0.1:" + server.address().port;
  const worker = new OutboxWorker(db);
  try {
    await db.outboxEvent.deleteMany();
    const id = randomUUID();
    await db.outboxEvent.create({
      data: {
        id,
        payload: {
          eventId: id,
          schemaVersion: 1,
          resourceId: randomUUID(),
          locationId: randomUUID(),
          occurredAt: new Date().toISOString(),
          resourceVersion: 1,
        },
      },
    });
    await worker.deliverBatch(new Date());
    let e = await db.outboxEvent.findUniqueOrThrow({ where: { id } });
    assert.equal(e.attempts, 1);
    assert.equal(e.deliveredAt, null);
    mode = 200;
    await worker.deliverBatch(new Date(Date.now() + 120000));
    e = await db.outboxEvent.findUniqueOrThrow({ where: { id } });
    assert.ok(e.deliveredAt);
    assert.equal(e.id, id);
  } finally {
    await db.$disconnect();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
