import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { connectionConfig } from "../database/connection-config.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

/** Single production client with verified remote TLS and UTC. Unit tests override it; hosted smoke uses the explicitly configured target. */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaPg(connectionConfig()),
      transactionOptions: { maxWait: 15000, timeout: 30000 },
    });
  }

  async onModuleInit() {
    await this.$connect();
    const rows = await this.$queryRaw<
      { zone: string }[]
    >`SELECT current_setting('TimeZone') AS zone`;
    if (rows[0]?.zone !== "UTC")
      throw new Error("Database session must use UTC");
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
