import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveApiSettings,
  outboxAutoStart,
} from "../../dist/runtime/deployment-settings.js";
test("local API retains the loopback development default", () =>
  assert.deepEqual(resolveApiSettings({}), { port: 3001, host: "127.0.0.1" }));
test("provider PORT takes precedence and Vercel uses an external bind", () =>
  assert.deepEqual(
    resolveApiSettings({ PORT: "10000", API_PORT: "3001", VERCEL: "1" }),
    { port: 10000, host: "0.0.0.0" },
  ));
test("invalid provider ports fail before application startup", () => {
  for (const PORT of ["", "0", "65536", "invalid", "1.5"])
    assert.throws(
      () => resolveApiSettings({ PORT }),
      /PORT must be a valid port number/,
    );
});
test("serverless APIs never own the continuous outbox loop", () =>
  assert.equal(outboxAutoStart({ VERCEL: "1" }), false));
test("explicit outbox disabling remains supported locally", () =>
  assert.equal(outboxAutoStart({ OUTBOX_DISABLED: "true" }), false));
test("standalone/local delivery remains enabled by default", () =>
  assert.equal(outboxAutoStart({}), true));
