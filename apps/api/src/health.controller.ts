import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service.js";
@Controller("health")
export class HealthController {
  constructor(private readonly db: PrismaService) {}
  @Get("live") liveness() {
    return { status: "ok", service: "buntu-commons-api" };
  }
  @Get("ready") async readiness() {
    await this.db.$queryRaw`SELECT 1`;
    return { status: "ok", database: "connected" };
  }
}
