const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

test('draft availability uses booking intervals, filters and half-open boundaries', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { SqlBookingAvailability } = await import('../dist/resources/sql-booking-availability.js');
  const { SqlResourceStore } = await import('../dist/resources/sql-resource-store.js');
  const db = new PGlite();
  try {
    for (const file of ['account-schema.draft.sql', 'catalog-schema.draft.sql', 'booking-availability.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const locationId = randomUUID();
    const inactiveLocationId = randomUUID();
    await db.query('INSERT INTO catalog_locations (id, name, timezone, active) VALUES ($1, $2, $3, TRUE), ($4, $5, $3, FALSE)',
      [locationId, 'Nairobi Hub', 'Africa/Nairobi', inactiveLocationId, 'Inactive Hub']);
    const ids = Array.from({ length: 6 }, () => randomUUID());
    const details = [
      ['Desk A', 'DESK', ['Power'], 'ACTIVE', locationId],
      ['Desk B', 'DESK', ['Wi-Fi'], 'ACTIVE', locationId],
      ['Room C', 'MEETING_ROOM', ['Power'], 'ACTIVE', locationId],
      ['Desk D', 'DESK', ['Power'], 'OUT_OF_SERVICE', locationId],
      ['Desk E', 'DESK', [], 'ARCHIVED', locationId],
      ['Desk F', 'DESK', [], 'ACTIVE', inactiveLocationId],
    ];
    for (let i = 0; i < ids.length; i++) {
      const [name, type, amenities, status, loc] = details[i];
      await db.query('INSERT INTO catalog_resources (id, location_id, name, type, capacity, amenities, status) VALUES ($1,$2,$3,$4,1,$5,$6)',
        [ids[i], loc, name, type, amenities, status]);
    }
    const insertBooking = (resourceId, start, end, status) => db.query(
      'INSERT INTO availability_booking_intervals (id, resource_id, starts_at, ends_at, status) VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), resourceId, start, end, status],
    );
    const before = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const after = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await insertBooking(ids[0], before, after, 'CANCELLED');
    await insertBooking(ids[0], before, after, 'COMPLETED');
    await insertBooking(ids[1], before, after, 'CONFIRMED');
    await insertBooking(ids[2], before, after, 'CHECKED_IN');
    await insertBooking(ids[0], '2039-01-01T11:00:00Z', '2039-01-01T12:00:00Z', 'CONFIRMED');

    const adapter = new SqlBookingAvailability(db);
    const store = new SqlResourceStore(db, { withTransaction: fn => db.transaction(fn) }, adapter);
    const current = await store.availability({ page: 1, pageSize: 20 });
    assert.equal(current.total, 4);
    const statuses = Object.fromEntries(current.items.map(item => [item.resource.name, item.status]));
    assert.deepEqual(statuses, { 'Desk A': 'AVAILABLE', 'Desk B': 'RESERVED', 'Desk D': 'OUT_OF_SERVICE', 'Room C': 'CHECKED_IN' });
    assert.ok(Date.parse(current.items.find(item => item.resource.id === ids[1]).nextChangeAt) > Date.now());
    assert.equal(JSON.stringify(current).includes('userId'), false);
    const filtered = await store.availability({ page: 1, pageSize: 20, locationId, amenity: 'power' });
    assert.equal(filtered.total, 3);
    assert.equal((await store.availability({ page: 1, pageSize: 20, search: '%' })).total, 0);
    const beyond = await store.availability({ page: 4, pageSize: 2 });
    assert.equal(beyond.total, 4);
    assert.deepEqual(beyond.items, []);

    const range = async (startsAt, endsAt) => (await store.availability({ page: 1, pageSize: 20, search: 'Desk A', startsAt, endsAt })).items[0];
    assert.equal((await range('2039-01-01T10:00:00Z', '2039-01-01T11:00:00Z')).status, 'AVAILABLE');
    assert.equal((await range('2039-01-01T11:00:00Z', '2039-01-01T12:00:00Z')).status, 'RESERVED');
    const afterBooking = await range('2039-01-01T12:00:00Z', '2039-01-01T13:00:00Z');
    assert.equal(afterBooking.status, 'AVAILABLE');
    assert.equal(afterBooking.nextChangeAt, null);
  } finally { await db.close(); }
});
