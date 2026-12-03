const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

async function createDatabase() {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql']) {
    await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
  }
  return db;
}

test('bootstrap and administrator changes use a disposable PostgreSQL transaction', async () => {
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const db = await createDatabase();
  try {
    const store = new SqlAdminStore({ withTransaction: fn => db.transaction(fn) });
    const bootstrap = new AdminBootstrap(store);
    const administration = new AccountAdministration(store);
    const accounts = new SqlAccountStore(db);
    const initial = { displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'a long passphrase' };
    assert.equal((await bootstrap.execute(initial, 'CREATE_FIRST_ADMIN')).kind, 'created');
    assert.equal((await bootstrap.execute({ ...initial, email: 'other@example.test' }, 'CREATE_FIRST_ADMIN')).kind, 'already-initialized');
    assert.equal(await accounts.createMember({ displayName: 'Peter Onyango', email: 'peter@example.test', passwordHash: 'test-hash' }), 'created');
    const rows = (await db.query('SELECT id, email, auth_version FROM accounts ORDER BY email')).rows;
    const admin = rows.find(row => row.email === 'judith@example.test');
    const member = rows.find(row => row.email === 'peter@example.test');
    assert.equal((await administration.update({ id: admin.id, authVersion: 0 }, admin.id, { active: false })).kind, 'last-admin');
    assert.equal((await administration.update({ id: admin.id, authVersion: 0 }, member.id, { role: 'ADMIN' })).kind, 'updated');
    assert.equal((await administration.update({ id: admin.id, authVersion: 0 }, admin.id, { active: false })).kind, 'updated');
    assert.equal((await administration.update({ id: member.id, authVersion: 1 }, member.id, { active: false })).kind, 'last-admin');
    const audit = (await db.query('SELECT action, role_changed, active_changed FROM account_audit_entries ORDER BY created_at, action')).rows;
    assert.equal(audit.length, 3);
    assert.equal(audit.filter(row => row.action === 'admin.bootstrap').length, 1);
  } finally { await db.close(); }
});

test('an audit failure rolls back the corresponding administrator change', async () => {
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const db = await createDatabase();
  try {
    const store = new SqlAdminStore({ withTransaction: fn => db.transaction(fn) });
    const accounts = new SqlAccountStore(db);
    const bootstrap = new AdminBootstrap(store);
    await bootstrap.execute({ displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'a long passphrase' }, 'CREATE_FIRST_ADMIN');
    await accounts.createMember({ displayName: 'Peter Onyango', email: 'peter@example.test', passwordHash: 'test-hash' });
    const rows = (await db.query('SELECT id, email FROM accounts')).rows;
    const admin = rows.find(row => row.email === 'judith@example.test');
    const member = rows.find(row => row.email === 'peter@example.test');
    await db.exec('DROP TABLE account_audit_entries');
    const administration = new AccountAdministration(store);
    await assert.rejects(administration.update({ id: admin.id, authVersion: 0 }, member.id, { role: 'ADMIN' }));
    const unchanged = (await db.query('SELECT role, auth_version FROM accounts WHERE id = $1', [member.id])).rows[0];
    assert.deepEqual(unchanged, { role: 'MEMBER', auth_version: 0 });
  } finally { await db.close(); }
});
