import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("npm workspace supports all three Node packages without including Cargo", () => {
  assert.ok(fs.existsSync("package.json"), "workspace manifest must exist");
  const p = JSON.parse(fs.readFileSync("package.json", "utf8"));
  assert.deepEqual(p.workspaces, [
    "apps/api",
    "apps/web",
    "packages/contracts",
  ]);
  for (const path of p.workspaces)
    assert.ok(fs.existsSync(path + "/package.json"));
  assert.ok(fs.existsSync("apps/realtime/Cargo.toml"));
});
