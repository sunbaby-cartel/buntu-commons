const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

test('location SQL operations recheck administrators and atomically queue resource events', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { SqlLocationStore } = await import('../dist/locations/sql-location-store.js');
  const db = new PGlite();
  try {
    for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql', 'catalog-schema.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const bootstrap = new AdminBootstrap(new SqlAdminStore(transactions));
    const accounts = new SqlAccountStore(db);
    const locations = new SqlLocationStore(db, transactions);
    await bootstrap.execute({ displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'a long passphrase' }, 'CREATE_FIRST_ADMIN');
    await accounts.createMember({ displayName: 'Peter Onyango', email: 'peter@example.test', passwordHash: 'test-hash' });
    const people = (await db.query('SELECT id, email FROM accounts')).rows;
    const admin = { id: people.find(p => p.email === 'judith@example.test').id, authVersion: 0 };
    const member = { id: people.find(p => p.email === 'peter@example.test').id, authVersion: 0 };
    const input = { name: 'Nairobi Hub', timezone: 'Africa/Nairobi' };
    assert.equal((await locations.create(member, input)).kind, 'forbidden');
    assert.equal((await locations.create({ ...admin, authVersion: 1 }, input)).kind, 'forbidden');
    const created = await locations.create(admin, input);
    assert.equal(created.kind, 'ok');
    const id = created.location.id;
    assert.equal((await locations.list({ page: 1, pageSize: 10, search: 'NAIROBI' })).total, 1);
    assert.equal((await locations.list({ page: 1, pageSize: 10, search: '%' })).total, 0);
    assert.deepEqual(await locations.find(id), created.location);
    const resourceId = randomUUID();
    await db.query("INSERT INTO catalog_resources (id, location_id, name, type, capacity, status) VALUES ($1, $2, $3, 'DESK', 1, 'ACTIVE')", [resourceId, id, 'Desk 1']);
    assert.equal((await locations.update(admin, id, { active: false })).kind, 'ok');
    const event = (await db.query('SELECT payload FROM catalog_outbox_events')).rows[0].payload;
    assert.equal(event.resourceId, resourceId);
    assert.equal(event.locationId, id);
    assert.equal(event.resourceVersion, 2);
    assert.equal(event.schemaVersion, 1);
    assert.equal(JSON.stringify(event).includes('judith@example.test'), false);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_audit_entries')).rows[0].count, 2);
    assert.equal((await locations.update(admin, id, { active: false })).kind, 'ok');
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_outbox_events')).rows[0].count, 1);
    await db.exec('DROP TABLE catalog_audit_entries');
    await assert.rejects(locations.update(admin, id, { active: true }));
    assert.equal((await locations.find(id)).active, false);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_outbox_events')).rows[0].count, 1);
  } finally { await db.close(); }
});
