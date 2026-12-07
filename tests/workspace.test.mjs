import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("root commands preserve independently locked Node packages and a separate Cargo crate", () => {
  const root = JSON.parse(fs.readFileSync("package.json", "utf8"));
  assert.equal(root.private, true);
  assert.equal(
    root.workspaces,
    undefined,
    "the team deliberately retains independent package locks",
  );
  for (const directory of ["apps/api", "apps/web", "packages/contracts"])
    assert.ok(fs.existsSync(directory + "/package.json"));
  for (const directory of ["apps/api", "apps/web"])
    assert.ok(fs.existsSync(directory + "/package-lock.json"));
  assert.match(root.scripts["dev:api"], /--prefix apps\/api/);
  assert.match(root.scripts["dev:web"], /--prefix apps\/web/);
  assert.match(root.scripts["dev:realtime"], /apps\/realtime\/Cargo.toml/);
  assert.ok(fs.existsSync("apps/realtime/Cargo.lock"));
});
