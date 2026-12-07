const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

test("Vercel API never starts a continuous outbox interval", async () => {
  const { OutboxWorker } = await import("../dist/events/outbox.worker.js");
  const previous = process.env.VERCEL,
    disabled = process.env.OUTBOX_DISABLED,
    original = setInterval;
  process.env.VERCEL = "1";
  delete process.env.OUTBOX_DISABLED;
  let started = 0;
  global.setInterval = () => {
    started++;
    return 0;
  };
  const worker = new OutboxWorker({});
  try {
    worker.onModuleInit();
    assert.equal(
      started,
      0,
      "serverless invocations must not own continuous delivery",
    );
  } finally {
    worker.onModuleDestroy();
    global.setInterval = original;
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
    if (disabled === undefined) delete process.env.OUTBOX_DISABLED;
    else process.env.OUTBOX_DISABLED = disabled;
  }
});

test("invalid provider PORT is rejected before database or server startup", () => {
  const result = spawnSync(process.execPath, ["dist/main.js"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      PORT: "invalid",
      VERCEL: "1",
      DATABASE_URL: "postgresql://unused@127.0.0.1:1/unused",
      JWT_SECRET: Buffer.alloc(32, 2).toString("base64url"),
      INTERNAL_SERVICE_SECRET: Buffer.alloc(32, 3).toString("base64url"),
    },
    timeout: 20000,
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PORT must be a valid port number/);
});
