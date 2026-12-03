const test = require('node:test');
const assert = require('node:assert/strict');

test('bootstrapping requires explicit confirmation and hashes the initial password', async () => {
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { verifyPassword } = await import('../dist/auth/password.js');
  const writes = [];
  const bootstrap = new AdminBootstrap({ createFirstAdministrator: async input => { writes.push(input); return 'created'; } });
  const input = { displayName: 'Judith Kerubo', email: ' ADMIN@EXAMPLE.TEST ', password: 'a long passphrase' };
  assert.equal((await bootstrap.execute(input, '')).kind, 'confirmation-required');
  assert.equal((await bootstrap.execute({ ...input, role: 'ADMIN' }, 'CREATE_FIRST_ADMIN')).kind, 'invalid');
  assert.equal(writes.length, 0);
  assert.equal((await bootstrap.execute(input, 'CREATE_FIRST_ADMIN')).kind, 'created');
  assert.equal(writes[0].email, 'admin@example.test');
  assert.equal(writes[0].password, undefined);
  assert.equal(await verifyPassword(input.password, writes[0].passwordHash), true);
});

test('existing administrator and duplicate account results do not create an account in the fake', async () => {
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const input = { displayName: 'Judith Kerubo', email: 'admin@example.test', password: 'a long passphrase' };
  for (const expected of ['already-initialized', 'duplicate-email']) {
    const bootstrap = new AdminBootstrap({ createFirstAdministrator: async () => expected });
    assert.equal((await bootstrap.execute(input, 'CREATE_FIRST_ADMIN')).kind, expected);
  }
  const failure = new AdminBootstrap({ createFirstAdministrator: async () => { throw new Error('database unavailable'); } });
  await assert.rejects(failure.execute(input, 'CREATE_FIRST_ADMIN'), /database unavailable/);
});
