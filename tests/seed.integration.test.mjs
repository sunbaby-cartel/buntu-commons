import "./test-environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import pg from "pg";
test("seed refuses implicit execution and repeats without duplicate resources", async () => {
  let r = spawnSync(process.execPath, ["apps/api/dist/seed.js"], {
    env: { ...process.env, SEED_DEMO_DATA: "false" },
    encoding: "utf8",
  });
  assert.notEqual(r.status, 0, "seed must reject without opt-in");
  for (let i = 0; i < 2; i++) {
    r = spawnSync(process.execPath, ["apps/api/dist/seed.js"], {
      env: {
        ...process.env,
        SEED_DEMO_DATA: "true",
        CONFIRM_DEVELOPMENT_DATABASE: "true",
        DEMO_PASSWORD: process.env.DEMO_PASSWORD,
      },
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr);
  }
  const p = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    const { rows } = await p.query(
      'SELECT count(*)::int AS n FROM "Resource" WHERE "locationId"=\'00000000-0000-4000-8000-00000000a001\'',
    );
    assert.equal(rows[0].n, 8);
  } finally {
    await p.end();
  }
});
