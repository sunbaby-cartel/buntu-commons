import test from "node:test";
import assert from "node:assert/strict";
import { collectBookingCreates } from "../../scripts/booking-outcomes.mjs";
test("retains successful synthetic booking IDs when the other request rejects", async () => {
  const ids = new Set();
  await assert.rejects(
    collectBookingCreates(
      [
        Promise.resolve({ status: 201, data: { id: "owned-booking" } }),
        Promise.reject(Error("response timeout")),
      ],
      ids,
    ),
  );
  assert.deepEqual([...ids], ["owned-booking"]);
});
test("retains all created IDs when an unexpected pair of creations must be cleaned up", async () => {
  const ids = new Set();
  await collectBookingCreates(
    [
      Promise.resolve({ status: 201, data: { id: "first" } }),
      Promise.resolve({ status: 201, data: { id: "second" } }),
    ],
    ids,
  );
  assert.deepEqual([...ids], ["first", "second"]);
});
test("healthy conflict pair preserves responses and only registers the created ID", async () => {
  const ids = new Set();
  const results = await collectBookingCreates(
    [
      Promise.resolve({ status: 201, data: { id: "owned" } }),
      Promise.resolve({ status: 409, data: { message: "conflict" } }),
    ],
    ids,
  );
  assert.deepEqual(
    results.map((x) => x.status),
    [201, 409],
  );
  assert.deepEqual([...ids], ["owned"]);
});
