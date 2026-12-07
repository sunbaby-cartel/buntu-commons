const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('authenticated HTTP availability reads the draft booking model without exposing bookings', async () => {
  await import('reflect-metadata');
  const { PGlite } = await import('@electric-sql/pglite');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { SqlResourceStore } = await import('../dist/resources/sql-resource-store.js');
  const { SqlBookingAvailability } = await import('../dist/resources/sql-booking-availability.js');
  const { ResourcesController, RESOURCE_STORE } = await import('../dist/resources/resources.controller.js');
  const db = new PGlite();
  let app;
  try {
    for (const file of ['account-schema.draft.sql', 'catalog-schema.draft.sql', 'booking-availability.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const accounts = new SqlAccountStore(db);
    await accounts.createMember({ displayName: 'Judith Kerubo', email: 'judith@example.test', passwordHash: 'test-hash' });
    const user = (await db.query('SELECT id FROM accounts WHERE email = $1', ['judith@example.test'])).rows[0];
    const locationId = randomUUID();
    const resourceId = randomUUID();
    await db.query('INSERT INTO catalog_locations (id, name, timezone) VALUES ($1, $2, $3)', [locationId, 'Nairobi Hub', 'Africa/Nairobi']);
    await db.query("INSERT INTO catalog_resources (id, location_id, name, type, capacity, status) VALUES ($1, $2, $3, 'DESK', 1, 'ACTIVE')", [resourceId, locationId, 'Desk 1']);
    await db.query("INSERT INTO availability_booking_intervals (id, resource_id, starts_at, ends_at, status) VALUES ($1, $2, $3, $4, 'CONFIRMED')", [randomUUID(), resourceId, '2039-01-01T11:00:00Z', '2039-01-01T12:00:00Z']);
    const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
    const token = await tokens.issue({ userId: user.id, authVersion: 0 });
    const transactions = { withTransaction: fn => db.transaction(fn) };
    class TestModule {}
    Module({ controllers: [ResourcesController], providers: [AccessGuard,
      { provide: AUTHORIZATION, useValue: new Authorization(tokens, accounts) },
      { provide: RESOURCE_STORE, useValue: new SqlResourceStore(db, transactions, new SqlBookingAvailability(db)) },
    ] })(TestModule);
    app = await NestFactory.create(TestModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const base = `http://127.0.0.1:${port}/resources/availability`;
    const suffix = '?startsAt=2039-01-01T11:00:00Z&endsAt=2039-01-01T12:00:00Z&type=DESK';
    assert.equal((await fetch(base + suffix)).status, 401);
    const response = await fetch(base + suffix, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.total, 1);
    assert.equal(data.items[0].status, 'RESERVED');
    assert.equal(data.items[0].resource.name, 'Desk 1');
    assert.equal(data.items[0].resource.location.timezone, 'Africa/Nairobi');
    assert.equal(JSON.stringify(data).includes('judith@example.test'), false);
    const invalid = await fetch(base + '?startsAt=2039-01-01T11:00:00Z', { headers: { authorization: `Bearer ${token}` } });
    assert.equal(invalid.status, 400);
  } finally {
    if (app) await app.close();
    await db.close();
  }
});
