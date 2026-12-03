const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('SQL tickets are single use and account changes invalidate new and outstanding tickets', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { SqlConnectionTicketStore } = await import('../dist/auth/sql-connection-ticket-store.js');
  const { ConnectionTickets, TicketIdentityInvalidError } = await import('../dist/auth/connection-tickets.js');
  const db = new PGlite();
  try {
    for (const file of ['account-schema.draft.sql', 'connection-tickets.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const accounts = new SqlAccountStore(db);
    await accounts.createMember({ displayName: 'Judith Kerubo', email: 'judith@example.test', passwordHash: 'test-hash' });
    const user = (await db.query('SELECT id FROM accounts WHERE email = $1', ['judith@example.test'])).rows[0];
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const store = new SqlConnectionTicketStore(transactions);
    const now = new Date('2026-12-03T10:00:00Z');
    const tickets = new ConnectionTickets(store, () => now);
    const first = await tickets.issue({ userId: user.id, authVersion: 0 });
    const saved = (await db.query('SELECT ticket_hash FROM connection_tickets')).rows;
    assert.equal(saved.length, 1);
    assert.notEqual(saved[0].ticket_hash, first.ticket);
    const attempts = await Promise.all([tickets.consume(first.ticket), tickets.consume(first.ticket)]);
    assert.equal(attempts.filter(Boolean).length, 1);
    assert.deepEqual(attempts.find(Boolean), { userId: user.id });
    const stale = await tickets.issue({ userId: user.id, authVersion: 0 });
    await db.query('UPDATE accounts SET auth_version = auth_version + 1 WHERE id = $1', [user.id]);
    assert.equal(await tickets.consume(stale.ticket), null);
    await assert.rejects(tickets.issue({ userId: user.id, authVersion: 0 }), TicketIdentityInvalidError);
    const current = await tickets.issue({ userId: user.id, authVersion: 1 });
    await db.query('UPDATE accounts SET active = false WHERE id = $1', [user.id]);
    assert.equal(await tickets.consume(current.ticket), null);
    await assert.rejects(tickets.issue({ userId: user.id, authVersion: 1 }), TicketIdentityInvalidError);
  } finally { await db.close(); }
});
