import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
require("dotenv").config({
  path: new URL("../.env", import.meta.url),
  quiet: true,
});
const api = (
  process.env.SMOKE_API_URL || "http://127.0.0.1:3001/api/v1"
).replace(/\/$/, "");
const realtime = process.env.REALTIME_URL || "http://127.0.0.1:3002";
const web =
  process.env.SMOKE_WEB_URL ||
  process.env.WEB_ORIGIN ||
  "http://localhost:5173";
export async function runSmoke({
  demo = false,
  password = process.env.SMOKE_DEMO_PASSWORD,
} = {}) {
  const results = [];
  async function check(label, path, expected = 200, token, body) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    if (response.status !== expected)
      throw Error(
        label +
          " returned HTTP " +
          response.status +
          " (expected " +
          expected +
          ")",
      );
    const text = await response.text();
    results.push({ check: label, status: response.status });
    return text ? JSON.parse(text) : null;
  }
  await check("API liveness", api + "/health/live");
  await check("Supabase-backed API readiness", api + "/health/ready");
  await check("Rust liveness", realtime + "/health/live");
  await check("Resources require login", api + "/resources", 401);
  const frontend = await fetch(web, { signal: AbortSignal.timeout(10000) });
  if (frontend.status !== 200) throw Error("Frontend unavailable");
  await frontend.body?.cancel();
  results.push({ check: "Frontend document", status: 200 });
  const sessions = {};
  if (demo) {
    if (!password)
      throw Error(
        "SMOKE_DEMO_PASSWORD is required for --demo; no password is printed",
      );
    for (const role of ["admin", "staff", "member"]) {
      const email = "demo-" + role + "@example.test";
      const auth = await check(
        role + " demo login",
        api + "/auth/login",
        200,
        undefined,
        { email, password },
      );
      if (
        auth.user?.role !== role.toUpperCase() ||
        auth.user?.email !== email ||
        !auth.accessToken
      )
        throw Error("Demo login identity mismatch");
      sessions[role] = auth;
    }
    const member = sessions.member.accessToken,
      admin = sessions.admin.accessToken;
    const location = "00000000-0000-4000-8000-00000000a001";
    const board = await check(
      "Live availability from Supabase",
      api + "/resources/availability?locationId=" + location + "&pageSize=100",
      200,
      member,
    );
    if (board.items.length !== 8)
      throw Error("Expected eight synthetic demo resources");
    await check(
      "Member cannot administer accounts",
      api + "/users",
      403,
      member,
    );
    await check(
      "Staff cannot administer accounts",
      api + "/users",
      403,
      sessions.staff.accessToken,
    );
    await check(
      "Administrator can list accounts",
      api + "/users?pageSize=1",
      200,
      admin,
    );
    await check("Member bookings", api + "/bookings", 200, member);
    const { default: WebSocket } = await import("ws");
    const ticket = await check(
      "Single-use realtime ticket",
      api + "/auth/ws-ticket",
      200,
      member,
      {},
    );
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(realtime.replace(/^http/, "ws") + "/ws", {
        origin: web,
      });
      const timer = setTimeout(() => {
        ws.terminate();
        reject(Error("Realtime ready deadline exceeded"));
      }, 15000);
      ws.on("open", () =>
        ws.send(
          JSON.stringify({ type: "authenticate", ticket: ticket.ticket }),
        ),
      );
      ws.on("message", (raw) => {
        let message;
        try {
          message = JSON.parse(raw);
        } catch {
          return;
        }
        if (message.type === "ready") {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      });
      ws.on("error", () => {
        clearTimeout(timer);
        reject(Error("Realtime connection rejected"));
      });
    });
    results.push({
      check: "Authenticated Rust WebSocket ready",
      status: "ready",
    });
  }
  return {
    target: "configured hosted database; no local database fallback",
    demo,
    checks: results,
    sessions,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runSmoke({ demo: process.argv.includes("--demo") })
    .then(({ sessions, ...receipt }) =>
      console.log(JSON.stringify(receipt, null, 2)),
    )
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
