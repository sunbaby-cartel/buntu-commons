const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
test("a relocated API package loads its bundled verified Supabase CA without a repository-root layout", async () => {
  const dir = fs.mkdtempSync(
    path.join(process.env.TMPDIR || os.tmpdir(), "buntu-ca-package-"),
  );
  try {
    fs.mkdirSync(path.join(dir, "dist/database"), { recursive: true });
    fs.mkdirSync(path.join(dir, "certs"));
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ type: "module" }),
    );
    fs.symlinkSync(
      path.resolve(__dirname, "../node_modules"),
      path.join(dir, "node_modules"),
      "dir",
    );
    fs.copyFileSync(
      path.resolve(__dirname, "../dist/database/connection-config.js"),
      path.join(dir, "dist/database/connection-config.js"),
    );
    const ca = fs.readFileSync(
      path.resolve(__dirname, "../certs/supabase-root-2021.crt"),
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "certs/supabase-root-2021.crt"), ca);
    const { connectionConfig } = await import(
      pathToFileURL(path.join(dir, "dist/database/connection-config.js")).href
    );
    const cfg = connectionConfig(
      "postgresql://fixture:fixture@fixture.supabase.co:5432/postgres",
    );
    assert.equal(cfg.ssl.rejectUnauthorized, true);
    assert.equal(cfg.ssl.ca, ca);
    assert.equal(cfg.options, "-c timezone=UTC");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
