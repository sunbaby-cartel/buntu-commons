const test = require('node:test');
const assert = require('node:assert/strict');

// This fake illustrates the storage contract; database atomicity needs integration tests.
function fakeStore() {
  const rows = new Map();
  let active = true;
  let authVersion = 0;
  return {
    rows,
    setActive(value) { active = value; },
    setAuthVersion(value) { authVersion = value; },
    async create(row) { rows.set(row.hash, { ...row, used: false }); },
    async consumeActive(hash, now) {
      const row = rows.get(hash);
      if (!row || row.used || !active || row.authVersion !== authVersion || row.expiresAt <= now) return null;
      row.used = true;
      return { userId: row.userId };
    },
  };
}

test('only a digest is stored and concurrent redemption succeeds once in the fake store', async () => {
  const { ConnectionTickets } = await import('../dist/auth/connection-tickets.js');
  const store = fakeStore();
  const id = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const now = new Date('2026-01-01T00:00:00Z');
  const service = new ConnectionTickets(store, () => now);
  const issued = await service.issue({ userId: id, authVersion: 0 });
  assert.equal(issued.expiresAt.toISOString(), '2026-01-01T00:00:30.000Z');
  assert.equal(store.rows.has(issued.ticket), false);
  assert.match([...store.rows.keys()][0], /^[a-f0-9]{64}$/);
  const results = await Promise.all([service.consume(issued.ticket), service.consume(issued.ticket)]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(results.find(Boolean), { userId: id });
  assert.equal(await service.consume(issued.ticket), null);
});

test('expired, malformed and inactive-account tickets are rejected by the fake store', async () => {
  const { ConnectionTickets } = await import('../dist/auth/connection-tickets.js');
  const store = fakeStore();
  let now = new Date('2026-01-01T00:00:00Z');
  const service = new ConnectionTickets(store, () => now);
  const id = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const first = await service.issue({ userId: id, authVersion: 0 });
  now = new Date('2026-01-01T00:00:30Z');
  assert.equal(await service.consume(first.ticket), null);
  const second = await service.issue({ userId: id, authVersion: 0 });
  store.setActive(false);
  assert.equal(await service.consume(second.ticket), null);
  assert.equal(await service.consume('malformed'), null);
  store.setActive(true);
  const revoked = await service.issue({ userId: id, authVersion: 0 });
  store.setAuthVersion(1);
  assert.equal(await service.consume(revoked.ticket), null);
  await assert.rejects(service.issue({ userId: 'invalid-id', authVersion: 0 }));
  await assert.rejects(service.issue({ userId: id, authVersion: -1 }));
});
