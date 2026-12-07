const test = require("node:test");
const assert = require("node:assert/strict");

test("the isolated health controller returns liveness and unknown routes stay missing", async () => {
  await import("reflect-metadata");
  const { NestFactory } = await import("@nestjs/core");
  const { Test } = await import("@nestjs/testing");
  const { HealthController } = await import("../dist/health.controller.js");
  const { PrismaService } = await import("../dist/prisma/prisma.service.js");
  const { configureApp } = await import("../dist/configure-app.js");
  const module = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: PrismaService, useValue: {} }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app, "http://localhost:5173");

  try {
    await app.listen(0, "127.0.0.1");
    const { port } = app.getHttpServer().address();
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/health/live`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: "ok",
      service: "buntu-commons-api",
    });
    const unknown = await fetch(`http://127.0.0.1:${port}/api/v1/not-a-route`);
    assert.equal(unknown.status, 404);
  } finally {
    await app.close();
  }
});
