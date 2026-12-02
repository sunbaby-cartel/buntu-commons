const test = require("node:test");
const assert = require("node:assert/strict");

test("the API returns a liveness response and does not invent other routes", async () => {
  await import("reflect-metadata");
  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../dist/app.module.js");
  const { configureApp } = await import("../dist/configure-app.js");
  const app = await NestFactory.create(AppModule, { logger: false });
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
