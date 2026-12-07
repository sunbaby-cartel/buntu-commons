import { test } from "node:test";
import assert from "node:assert/strict";
import { runBookingSmoke } from "../../../scripts/smoke-booking.mjs";
const enabled = process.env.SMOKE_ALLOW_DEMO_WRITES === "true";
test(
  "public production API, booking lifecycle and realtime delivery",
  { skip: !enabled, timeout: 180000 },
  async (t) => {
    assert.ok(
      process.env.SMOKE_API_URL?.startsWith("https://"),
      "An explicit HTTPS API target is required",
    );
    assert.ok(
      process.env.SMOKE_WEB_URL?.startsWith("https://"),
      "An explicit HTTPS frontend target is required",
    );
    assert.ok(
      process.env.REALTIME_URL?.startsWith("https://"),
      "An explicit HTTPS realtime target is required",
    );
    const receipt = (await runBookingSmoke()) as { checks: Array<{check:string;status:string|number}> };
    const status = (name: string) =>
      receipt.checks.find((c) => c.check === name)?.status;
    await t.test("member and staff cannot administer accounts", () => {
      assert.equal(status("Member cannot administer accounts"), 403);
      assert.equal(status("Staff cannot administer accounts"), 403);
    });
    await t.test(
      "concurrent overlapping reservations produce one conflict",
      () =>
        assert.equal(
          status("Real Supabase concurrent overlap exclusion"),
          "201 + 409",
        ),
    );
    await t.test("both authenticated clients receive committed changes", () =>
      assert.equal(
        status("Transactional outbox → Rust → two authenticated clients"),
        "resource.changed received",
      ),
    );
    await t.test("arrival ownership, staff role and replay are enforced", () =>
      assert.equal(
        status(
          "Owner arrival token, staff permission and duplicate-scan protection",
        ),
        "verified",
      ),
    );
    await t.test("staff checkout releases the remaining interval", () =>
      assert.equal(
        status("Staff checkout releases the remaining interval"),
        "COMPLETED → AVAILABLE",
      ),
    );
  },
);
