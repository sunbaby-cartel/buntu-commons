const { test } = require("node:test");
const assert = require("node:assert/strict");
test("demo seed refuses promotion of an existing identity", async () => {
  const { assertDemoAccount } = await import("../dist/seed.js");
  assert.throws(
    () => assertDemoAccount({ role: "MEMBER", active: true }, "ADMIN"),
    /refusing to promote/,
  );
});
test("demo seed refuses silently reactivating an existing identity", async () => {
  const { assertDemoAccount } = await import("../dist/seed.js");
  assert.throws(
    () => assertDemoAccount({ role: "STAFF", active: false }, "STAFF"),
    /unexpected role/,
  );
});
test("demo seed accepts only absent or matching active identities", async () => {
  const { assertDemoAccount } = await import("../dist/seed.js");
  assert.doesNotThrow(() => assertDemoAccount(null, "ADMIN"));
  assert.doesNotThrow(() =>
    assertDemoAccount({ role: "ADMIN", active: true }, "ADMIN"),
  );
});
