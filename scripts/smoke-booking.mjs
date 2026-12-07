import { pathToFileURL } from "node:url";
import { collectBookingCreates } from "./booking-outcomes.mjs";
import { runSmoke } from "./smoke.mjs";
import WebSocket from "ws";
const api = (
  process.env.SMOKE_API_URL || "http://127.0.0.1:3001/api/v1"
).replace(/\/$/, "");
const origin =
  process.env.SMOKE_WEB_URL ||
  process.env.WEB_ORIGIN ||
  "http://localhost:5173";
const realtime = process.env.REALTIME_URL || "http://127.0.0.1:3002";
const locationId = "00000000-0000-4000-8000-00000000a001",
  resourceId = "00000000-0000-4000-8000-00000000b004";
export async function runBookingSmoke() {
  if (process.env.SMOKE_ALLOW_DEMO_WRITES !== "true")
    throw Error(
      "Explicit SMOKE_ALLOW_DEMO_WRITES=true is required; writes are limited to the synthetic demo venue",
    );
  const receipt = await runSmoke({ demo: true });
  const { member, staff } = receipt.sessions;
  const checks = [...receipt.checks];
  async function request(path, token, body) {
    const r = await fetch(api + path, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    const data = await r.json();
    return { status: r.status, data };
  }
  const target = await request("/resources/" + resourceId, member.accessToken);
  if (
    target.status !== 200 ||
    target.data.locationId !== locationId ||
    target.data.name !== "Demo Desk 4"
  )
    throw Error("Synthetic resource identity check failed; no booking created");
  const sockets = [];
  async function connect(token) {
    const grant = await request("/auth/ws-ticket", token, {});
    if (grant.status !== 200) throw Error("Ticket grant failed");
    const events = [];
    const ws = new WebSocket(realtime.replace(/^http/, "ws") + "/ws", {
      origin,
    });
    sockets.push(ws);
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Socket ready timeout")),
        15000,
      );
      ws.on("open", () =>
        ws.send(
          JSON.stringify({ type: "authenticate", ticket: grant.data.ticket }),
        ),
      );
      ws.on("message", (raw) => {
        const m = JSON.parse(raw);
        if (m.type === "ready") {
          clearTimeout(timeout);
          resolve();
        } else if (m.type === "resource.changed") events.push(m.event);
      });
      ws.on("error", () => {
        clearTimeout(timeout);
        reject(Error("Socket error"));
      });
    });
    return events;
  }
  const createdIds = new Set();
  let bookingId,
    finished = false;
  try {
    const first = await connect(member.accessToken),
      second = await connect(staff.accessToken);
    const startsAt = new Date(Date.now() + 30000),
      endsAt = new Date(+startsAt + 600000);
    const body = {
      resourceId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    };
    const results = await collectBookingCreates(
      [
        request("/bookings", member.accessToken, body),
        request("/bookings", member.accessToken, body),
      ],
      createdIds,
    );
    const created = results.find((r) => r.status === 201);
    bookingId = created?.data.id;
    if (JSON.stringify(results.map((x) => x.status).sort()) !== "[201,409]")
      throw Error(
        "Concurrent booking statuses were " +
          results.map((x) => x.status).join(","),
      );
    if (
      created.data.startsAt !== body.startsAt ||
      created.data.endsAt !== body.endsAt
    )
      throw Error("Booking UTC response differs from requested instants");
    checks.push({
      check: "Real Supabase concurrent overlap exclusion",
      status: "201 + 409",
    });
    const deadline = Date.now() + 30000;
    while (
      Date.now() < deadline &&
      (!first.some((e) => e.resourceId === resourceId) ||
        !second.some((e) => e.resourceId === resourceId))
    )
      await new Promise((r) => setTimeout(r, 100));
    if (
      !first.some((e) => e.resourceId === resourceId) ||
      !second.some((e) => e.resourceId === resourceId)
    )
      throw Error("Outbox event did not reach both authenticated clients");
    checks.push({
      check: "Transactional outbox → Rust → two authenticated clients",
      status: "resource.changed received",
    });
    const qr = await request(
      "/bookings/" + bookingId + "/check-in-token",
      member.accessToken,
      {},
    );
    if (qr.status !== 200 || !qr.data.token)
      throw Error("Owner token issue failed");
    if (
      (await request("/check-in", member.accessToken, { token: qr.data.token }))
        .status !== 403
    )
      throw Error("Member unexpectedly permitted staff check-in");
    if (Date.now() < +startsAt + 1000)
      await new Promise((r) => setTimeout(r, +startsAt + 1000 - Date.now()));
    const scan = await request("/check-in", staff.accessToken, {
      token: qr.data.token,
    });
    if (scan.status !== 200 || scan.data.booking?.status !== "CHECKED_IN")
      throw Error("Staff check-in failed with HTTP " + scan.status);
    const replay = await request("/check-in", staff.accessToken, {
      token: qr.data.token,
    });
    if (replay.status !== 200 || replay.data.alreadyCheckedIn !== true)
      throw Error("Duplicate scan was not idempotent");
    checks.push({
      check:
        "Owner arrival token, staff permission and duplicate-scan protection",
      status: "verified",
    });
    const checkout = await request(
      "/bookings/" + bookingId + "/check-out",
      staff.accessToken,
      {},
    );
    if (checkout.status !== 200 || checkout.data.status !== "COMPLETED")
      throw Error("Staff checkout failed");
    finished = true;
    const available = await request(
      "/resources/availability?locationId=" +
        locationId +
        "&pageSize=100&startsAt=" +
        encodeURIComponent(body.startsAt) +
        "&endsAt=" +
        encodeURIComponent(body.endsAt),
      member.accessToken,
    );
    if (
      available.status !== 200 ||
      available.data.items.find((x) => x.resource.id === resourceId)?.status !==
        "AVAILABLE"
    )
      throw Error("Checkout did not release the interval");
    checks.push({
      check: "Staff checkout releases the remaining interval",
      status: "COMPLETED → AVAILABLE",
    });
    return {
      target: "Supabase via verified TLS; existing data not reset",
      syntheticWriteScope: {
        locationId,
        resourceId,
        bookingId,
        requestedStartsAt: body.startsAt,
        requestedEndsAt: body.endsAt,
      },
      checks,
    };
  } finally {
    for (const ws of sockets) ws.close();
    if (!finished)
      for (const id of createdIds) {
        try {
          const result = await request(
            "/bookings/" + id + "/cancel",
            staff.accessToken,
            {},
          );
          if (result.status !== 200)
            console.error(
              "Synthetic booking cleanup needs review; no broad reset attempted",
            );
        } catch {
          console.error(
            "Synthetic booking cleanup request failed; no broad reset attempted",
          );
        }
      }
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runBookingSmoke()
    .then((receipt) => console.log(JSON.stringify(receipt, null, 2)))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
