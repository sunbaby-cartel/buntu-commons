const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('resource SQL operations protect writes, maintain versions and avoid invented availability', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { SqlLocationStore } = await import('../dist/locations/sql-location-store.js');
  const { SqlResourceStore } = await import('../dist/resources/sql-resource-store.js');
  const { AvailabilityUnavailableError } = await import('../dist/resources/availability-unavailable.js');
  const db = new PGlite();
  try {
    for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql', 'catalog-schema.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const accounts = new SqlAccountStore(db);
    const locations = new SqlLocationStore(db, transactions);
    const resources = new SqlResourceStore(db, transactions);
    await new AdminBootstrap(new SqlAdminStore(transactions)).execute(
      { displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'a long passphrase' }, 'CREATE_FIRST_ADMIN',
    );
    await accounts.createMember({ displayName: 'Peter Onyango', email: 'peter@example.test', passwordHash: 'test-hash' });
    const people = (await db.query('SELECT id, email FROM accounts')).rows;
    const admin = { id: people.find(p => p.email === 'judith@example.test').id, authVersion: 0 };
    const member = { id: people.find(p => p.email === 'peter@example.test').id, authVersion: 0 };
    const location = (await locations.create(admin, { name: 'Nairobi Hub', timezone: 'Africa/Nairobi' })).location;
    const input = { locationId: location.id, name: 'Desk 1', type: 'DESK', capacity: 1, amenities: ['Power'] };
    assert.equal((await resources.create(member, input)).kind, 'forbidden');
    const created = await resources.create(admin, input);
    assert.equal(created.kind, 'ok');
    assert.deepEqual(created.resource.location, location);
    assert.equal((await resources.create(admin, { ...input, name: 'desk 1' })).kind, 'conflict');
    const second = await resources.create(admin, { ...input, name: 'Desk 2' });
    assert.equal((await resources.update(admin, second.resource.id, { name: 'DESK 1' })).kind, 'conflict');
    assert.equal((await resources.list({ page: 1, pageSize: 10, search: 'desk' })).total, 2);
    assert.equal((await resources.list({ page: 1, pageSize: 10, search: '%' })).total, 0);
    assert.deepEqual(await resources.find(created.resource.id), created.resource);
    assert.equal((await resources.update(admin, created.resource.id, { status: 'ARCHIVED' })).kind, 'ok');
    assert.equal((await resources.find(created.resource.id)).status, 'ARCHIVED');
    const events = (await db.query('SELECT payload FROM catalog_outbox_events')).rows.map(row => row.payload);
    assert.deepEqual(events.filter(event => event.resourceId === created.resource.id).map(event => event.resourceVersion).sort(), [1, 2]);
    assert.equal(JSON.stringify(events).includes('judith@example.test'), false);
    await assert.rejects(resources.availability(), AvailabilityUnavailableError);
    await locations.update(admin, location.id, { active: false });
    assert.equal((await resources.find(created.resource.id)).location.active, false);
    assert.equal((await resources.create(admin, { ...input, name: 'Desk 3' })).kind, 'conflict');
    await db.exec('DROP TABLE catalog_outbox_events');
    await assert.rejects(resources.update(admin, second.resource.id, { capacity: 2 }));
    assert.equal((await resources.find(second.resource.id)).capacity, 1);
  } finally { await db.close(); }
});
