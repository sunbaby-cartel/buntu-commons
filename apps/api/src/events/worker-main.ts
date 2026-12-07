import "reflect-metadata";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaService } from "../prisma/prisma.service.js";
import { OutboxWorker } from "./outbox.worker.js";
async function main() {
  const db = new PrismaService();
  const worker = new OutboxWorker(db);
  const stop = new AbortController();
  const shutdown = () => stop.abort();
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  try {
    await db.onModuleInit();
    while (!stop.signal.aborted) {
      try {
        await worker.deliverBatch(new Date());
      } catch {
        console.error("outbox_batch_failed");
      }
      try {
        await delay(1000, undefined, { signal: stop.signal });
      } catch {
        if (!stop.signal.aborted) throw Error("worker_delay_failed");
      }
    }
  } finally {
    worker.onModuleDestroy();
    await db.onModuleDestroy();
  }
}
main().catch(() => {
  console.error("outbox_worker_failed");
  process.exitCode = 1;
});
