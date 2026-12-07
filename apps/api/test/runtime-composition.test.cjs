const { test } = require("node:test");
const assert = require("node:assert/strict");

async function application() {
  process.env.JWT_SECRET = "A".repeat(43);
  process.env.INTERNAL_SERVICE_SECRET = Buffer.alloc(32, 2).toString(
    "base64url",
  );
  process.env.OUTBOX_DISABLED = "true";
  const { Test } = await import("@nestjs/testing");
  const { AppModule } = await import("../dist/app.module.js");
  const { PrismaService } = await import("../dist/prisma/prisma.service.js");
  const { configureApp } = await import("../dist/configure-app.js");
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({
      $queryRaw: async () => [{ connected: 1 }],
      $connect: async () => {},
      $disconnect: async () => {},
      outboxEvent: { findMany: async () => [] },
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app, "http://localhost:5173");
  await app.listen(0, "127.0.0.1");
  return { app, base: (await app.getUrl()) + "/api/v1" };
}

test("real application composes resource protection rather than returning a missing route", async () => {
  const { app, base } = await application();
  try {
    assert.equal((await fetch(base + "/resources")).status, 401);
  } finally {
    await app.close();
  }
});

test("real application exposes database readiness independently from liveness", async () => {
  const { app, base } = await application();
  try {
    const response = await fetch(base + "/health/ready");
    assert.equal(response.status, 200);
  } finally {
    await app.close();
  }
});
