import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
test("documentation checker rejects broken relative links", () => {
  const dir = ".superpowers/doc-fixture";
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(dir + "/README.md", "[Broken](missing.md)");
    const r = spawnSync(process.execPath, [
      "scripts/check-docs.mjs",
      "--root",
      dir,
    ]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr.toString(), /Broken link/);
    writeFileSync(dir + "/missing.md", "# Existing target");
    const good = spawnSync(process.execPath, [
      "scripts/check-docs.mjs",
      "--root",
      dir,
    ]);
    assert.equal(good.status, 0, good.stderr.toString());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
