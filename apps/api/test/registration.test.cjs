const test = require('node:test');
const assert = require('node:assert/strict');

test('registration validates input, normalizes email and stores only a password hash', async () => {
  const { Registration } = await import('../dist/auth/registration.js');
  const { verifyPassword } = await import('../dist/auth/password.js');
  const writes = [];
  const registration = new Registration({ createMember: async data => { writes.push(data); return 'created'; } });
  const password = 'a long passphrase 🔒';
  assert.deepEqual(await registration.execute({ displayName: ' Judith Kerubo ', email: ' MEMBER@Example.test ', password }), { kind: 'accepted' });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].displayName, 'Judith Kerubo');
  assert.equal(writes[0].email, 'member@example.test');
  assert.equal(writes[0].role, undefined);
  assert.equal(writes[0].active, undefined);
  assert.equal(writes[0].password, undefined);
  assert.equal(await verifyPassword(password, writes[0].passwordHash), true);
});

test('registration rejects privileged, malformed and weak input before persistence', async () => {
  const { Registration } = await import('../dist/auth/registration.js');
  let writes = 0;
  const registration = new Registration({ createMember: async () => { writes++; return 'created'; } });
  const valid = { displayName: 'Judith Kerubo', email: 'member@example.test', password: 'a long passphrase' };
  for (const input of [
    { ...valid, role: 'ADMIN' }, { ...valid, active: true }, { ...valid, name: 'Judith Kerubo' },
    { ...valid, email: 'not-an-email' }, { ...valid, displayName: '  ' },
    { ...valid, password: 'short' }, { ...valid, password: '😀'.repeat(257) },
    null, [],
  ]) assert.deepEqual(await registration.execute(input), { kind: 'invalid' });
  assert.equal(writes, 0);
});

test('frontend name field is accepted without allowing extra privileges', async () => {
  const { Registration } = await import('../dist/auth/registration.js');
  const writes = [];
  const registration = new Registration({ createMember: async input => { writes.push(input); return 'created'; } });
  const input = { name: ' Judith Kerubo ', email: 'JUDITH@example.test', password: 'a long passphrase' };
  assert.deepEqual(await registration.execute(input), { kind: 'accepted' });
  assert.equal(writes[0].displayName, 'Judith Kerubo');
  assert.equal(writes[0].email, 'judith@example.test');
  assert.deepEqual(await registration.execute({ ...input, role: 'ADMIN' }), { kind: 'invalid' });
  assert.equal(writes.length, 1);
});

test('duplicate registration has the same result and database failures propagate', async () => {
  const { Registration } = await import('../dist/auth/registration.js');
  const input = { displayName: 'Judith Kerubo', email: 'member@example.test', password: 'a long passphrase' };
  const first = new Registration({ createMember: async () => 'created' });
  const duplicate = new Registration({ createMember: async () => 'duplicate' });
  assert.deepEqual(await first.execute(input), await duplicate.execute(input));
  const offline = new Registration({ createMember: async () => { throw new Error('database unavailable'); } });
  await assert.rejects(offline.execute(input), /database unavailable/);
});
