import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
test("default smoke surface makes only GET requests and omits login sessions", async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push(req.method + " " + req.url);
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/v1/resources") {
      res.statusCode = 401;
      res.end("{}");
    } else res.end(JSON.stringify({ status: "ok" }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  process.env.SMOKE_API_URL = base + "/api/v1";
  process.env.REALTIME_URL = base;
  process.env.SMOKE_WEB_URL = base;
  try {
    const { runSmoke } = await import("../../scripts/smoke.mjs");
    const result = await runSmoke();
    assert.equal(result.demo, false);
    assert.equal(result.checks.length, 5);
    assert.equal(seen.length, 5);
    assert.ok(seen.every((x) => x.startsWith("GET ")));
    assert.deepEqual(result.sessions, {});
  } finally {
    await new Promise((r) => server.close(r));
  }
});
