import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { z } from "zod";
import { outboxAutoStart } from "../runtime/deployment-settings.js";
export const eventSchema = z
  .object({
    eventId: z.string().uuid(),
    schemaVersion: z.literal(1),
    resourceId: z.string().uuid(),
    locationId: z.string().uuid(),
    occurredAt: z.string().datetime(),
    resourceVersion: z.number().int().min(1),
  })
  .strict();
@Injectable()
export class OutboxWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private active = false;
  private stopped = false;
  constructor(private db: PrismaService) {}
  onModuleInit() {
    if (outboxAutoStart())
      this.timer = setInterval(() => {
        void this.deliverBatch(new Date()).catch(() =>
          console.error("outbox_tick_failed"),
        );
      }, 1000);
  }
  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }
  async deliverBatch(now: Date) {
    if (this.active || this.stopped) return { delivered: 0, failed: 0 };
    this.active = true;
    let delivered = 0,
      failed = 0;
    try {
      const events = await this.db.outboxEvent.findMany({
        where: { deliveredAt: null, nextAttemptAt: { lte: now } },
        orderBy: { createdAt: "asc" },
        take: 50,
      });
      for (const e of events) {
        try {
          const payload = eventSchema.parse(e.payload);
          const r = await fetch(
            (process.env.REALTIME_URL ?? "http://127.0.0.1:3002") +
              "/internal/events",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + process.env.INTERNAL_SERVICE_SECRET,
              },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(3000),
            },
          );
          if (!r.ok) throw Error("delivery_rejected");
          await r.body?.cancel();
          await this.db.outboxEvent.update({
            where: { id: e.id },
            data: { deliveredAt: new Date(), attempts: { increment: 1 } },
          });
          delivered++;
        } catch {
          failed++;
          await this.db.outboxEvent.update({
            where: { id: e.id },
            data: {
              attempts: { increment: 1 },
              nextAttemptAt: new Date(
                +now +
                  Math.min(60000, 2 ** Math.min(e.attempts + 1, 16) * 1000) +
                  Math.random() * 500,
              ),
            },
          });
        }
      }
      return { delivered, failed };
    } finally {
      this.active = false;
    }
  }
}
