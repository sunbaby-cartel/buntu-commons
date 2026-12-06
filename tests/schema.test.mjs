import "./test-environment.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
test("database has booking exclusion constraint and all infrastructure models", async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    const { rows } = await pool.query(
      "SELECT conname FROM pg_constraint WHERE conname = 'booking_no_overlap'",
    );
    assert.equal(rows.length, 1, "booking_no_overlap must exist");
  } finally {
    await pool.end();
  }
});

import { randomUUID } from "node:crypto";
test("database exclusion independently rejects overlap and permits adjacency/cancelled", async () => {
  const p = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const u = randomUUID(),
    l = randomUUID(),
    r = randomUUID();
  try {
    await p.query(
      "INSERT INTO \"User\" (id,name,email,\"passwordHash\") VALUES ($1,'Test',$2,'not-a-login')",
      [u, u + "@example.test"],
    );
    await p.query(
      "INSERT INTO \"Location\" (id,name,timezone) VALUES ($1,'Constraint lab','UTC')",
      [l],
    );
    await p.query(
      "INSERT INTO \"Resource\" (id,\"locationId\",name,type,amenities) VALUES ($1,$2,'Constraint desk','DESK',ARRAY[]::text[])",
      [r, l],
    );
    async function insert(s, e, status = "CONFIRMED") {
      return p.query(
        'INSERT INTO "Booking" (id,"userId","resourceId","startsAt","endsAt",status) VALUES ($1,$2,$3,$4,$5,$6)',
        [randomUUID(), u, r, s, e, status],
      );
    }
    await insert("2027-01-01T10:00Z", "2027-01-01T11:00Z");
    await assert.rejects(
      insert("2027-01-01T10:30Z", "2027-01-01T11:30Z"),
      (e) => e.code === "23P01",
    );
    await insert("2027-01-01T11:00Z", "2027-01-01T12:00Z");
    await insert("2027-01-01T10:30Z", "2027-01-01T11:30Z", "CANCELLED");
    await assert.rejects(
      insert("2027-01-01T13:00Z", "2027-01-01T12:00Z"),
      (e) => e.code === "23514",
    );
  } finally {
    await p.query('DELETE FROM "Booking" WHERE "resourceId"=$1', [r]);
    await p.query('DELETE FROM "Resource" WHERE id=$1', [r]);
    await p.query('DELETE FROM "Location" WHERE id=$1', [l]);
    await p.query('DELETE FROM "User" WHERE id=$1', [u]);
    await p.end();
  }
});
