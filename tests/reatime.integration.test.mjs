import "./test-environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import WebSocket from "ws";
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    try {
      if (await fn()) return;
    } catch {}
    await delay(100);
  }
  throw Error("Timed out waiting for real service state");
}
test("Rust fan-out reaches two clients and durable events recover after receiver restart", async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const api = "http://127.0.0.1:3161/api/v1",
    realtime = "http://127.0.0.1:3162";
  const env = {
    ...process.env,
    API_PORT: "3161",
    REALTIME_PORT: "3162",
    REALTIME_URL: realtime,
    API_INTERNAL_URL: api,
  };
  const server = spawn(process.execPath, ["apps/api/dist/main.js"], {
    env,
    stdio: "ignore",
  });
  let rust;
  const sockets = [];
  function startRust() {
    rust = spawn("apps/realtime/target/debug/buntu-commons-realtime", [], {
      env,
      stdio: "ignore",
    });
  }
  async function stop(child) {
    if (child && child.exitCode === null) {
      const done = new Promise((r) => child.once("exit", r));
      child.kill("SIGTERM");
      await done;
    }
  }
  async function req(path, method = "GET", body, token) {
    const r = await fetch(api + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await r.json();
    assert.ok(r.ok, JSON.stringify(data));
    return data;
  }
  async function connect(token) {
    const { ticket } = await req("/auth/ws-ticket", "POST", {}, token);
    const ws = new WebSocket("ws://127.0.0.1:3162/ws", {
      headers: { Origin: "http://localhost:5173" },
    });
    sockets.push(ws);
    const received = [];
    ws.on("message", (d) => received.push(JSON.parse(d.toString())));
    await new Promise((resolve, reject) => {
      ws.once("open", () => {
        ws.send(JSON.stringify({ type: "authenticate", ticket }));
        resolve();
      });
      ws.once("error", reject);
    });
    await until(() => received.some((e) => e.type === "ready"));
    return { ws, received };
  }
  try {
    startRust();
    await until(async () => (await fetch(api + "/health/ready")).ok);
    await until(async () => (await fetch(realtime + "/health/live")).ok);
    const password = process.env.DEMO_PASSWORD;
    const admin = await req("/auth/login", "POST", {
        email: "admin@buntu.example",
        password,
      }),
      member = await req("/auth/login", "POST", {
        email: "amina@buntu.example",
        password,
      });
    const location = await req(
      "/locations",
      "POST",
      { name: "Realtime test " + randomUUID(), timezone: "UTC" },
      admin.accessToken,
    );
    const r = await req(
      "/resources",
      "POST",
      { locationId: location.id, name: "Realtime desk", type: "DESK" },
      admin.accessToken,
    );
    const a = await connect(member.accessToken),
      b = await connect(member.accessToken);
    await req(
      "/bookings",
      "POST",
      {
        resourceId: r.id,
        startsAt: new Date(Date.now() + 10000).toISOString(),
        endsAt: new Date(Date.now() + 600000).toISOString(),
      },
      member.accessToken,
    );
    await until(
      () =>
        a.received.some(
          (e) => e.event?.resourceId === r.id && e.event.resourceVersion >= 2,
        ) &&
        b.received.some(
          (e) => e.event?.resourceId === r.id && e.event.resourceVersion >= 2,
        ),
    );
    await stop(rust);
    await req(
      "/bookings",
      "POST",
      {
        resourceId: r.id,
        startsAt: new Date(Date.now() + 3600000).toISOString(),
        endsAt: new Date(Date.now() + 7200000).toISOString(),
      },
      member.accessToken,
    );
    await until(async () => {
      const { rows } = await pool.query(
        'SELECT 1 FROM "OutboxEvent" WHERE payload->>\'resourceId\'=$1 AND "deliveredAt" IS NULL AND attempts>0',
        [r.id],
      );
      return rows.length > 0;
    });
    startRust();
    await until(async () => (await fetch(realtime + "/health/live")).ok);
    await connect(member.accessToken);
    await until(async () => {
      const { rows } = await pool.query(
        'SELECT 1 FROM "OutboxEvent" WHERE payload->>\'resourceId\'=$1 AND "deliveredAt" IS NULL',
        [r.id],
      );
      return rows.length === 0;
    });
    const snapshot = await req(
      "/bookings?pageSize=100",
      "GET",
      undefined,
      member.accessToken,
    );
    assert.ok(snapshot.items.filter((x) => x.resourceId === r.id).length >= 2);
    await new Promise((resolve, reject) => {
      const bad = new WebSocket("ws://127.0.0.1:3162/ws?ticket=not-allowed", {
        headers: { Origin: "http://localhost:5173" },
      });
      bad.on("unexpected-response", (_req, res) => {
        assert.equal(res.statusCode, 403);
        res.resume();
        resolve();
      });
      bad.on("open", () => {
        bad.terminate();
        reject(Error("URL credential accepted"));
      });
      bad.on("error", reject);
    });
  } finally {
    for (const ws of sockets) ws.terminate();
    await stop(rust);
    await stop(server);
    await pool.end();
  }
});
