const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('SQL account directory rechecks administrators and returns accurate pages without secrets', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { SqlAccountDirectory } = await import('../dist/users/sql-account-directory.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const db = new PGlite();
  try {
    for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const bootstrap = new AdminBootstrap(new SqlAdminStore(transactions));
    const accounts = new SqlAccountStore(db);
    const directory = new SqlAccountDirectory(transactions);
    await bootstrap.execute({ displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'a long passphrase' }, 'CREATE_FIRST_ADMIN');
    await accounts.createMember({ displayName: 'Peter Onyango', email: 'peter@example.test', passwordHash: 'test-hash' });
    await accounts.createMember({ displayName: 'Mike Ndolo', email: 'mike@example.test', passwordHash: 'test-hash' });
    const rows = (await db.query('SELECT id, email FROM accounts')).rows;
    const adminId = rows.find(row => row.email === 'judith@example.test').id;
    const memberId = rows.find(row => row.email === 'peter@example.test').id;
    const admin = { id: adminId, authVersion: 0 };
    const first = await directory.list(admin, { page: 1, pageSize: 2 });
    assert.equal(first.kind, 'ok');
    assert.equal(first.total, 3);
    assert.equal(first.items.length, 2);
    assert.deepEqual(Object.keys(first.items[0]).sort(), ['active', 'displayName', 'email', 'id', 'role']);
    const beyond = await directory.list(admin, { page: 5, pageSize: 2 });
    assert.equal(beyond.total, 3);
    assert.deepEqual(beyond.items, []);
    assert.equal((await directory.list(admin, { page: 1, pageSize: 20, search: 'ONYANGO' })).total, 1);
    assert.equal((await directory.list(admin, { page: 1, pageSize: 20, search: '%' })).total, 0);
    assert.equal((await directory.list({ id: memberId, authVersion: 0 }, { page: 1, pageSize: 20 })).kind, 'forbidden');
    assert.equal((await directory.list({ id: adminId, authVersion: 1 }, { page: 1, pageSize: 20 })).kind, 'forbidden');
  } finally { await db.close(); }
});
