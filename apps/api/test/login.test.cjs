const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('login issues a token only for the correct password of an active account', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { hashPassword } = await import('../dist/auth/password.js');
  const { Login } = await import('../dist/auth/login.js');
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const account = { id: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', name: 'Judith Kerubo', email: 'member@example.test', role: 'MEMBER', active: true, authVersion: 3, passwordHash: await hashPassword('correct password') };
  const login = await Login.create({ findByEmail: async email => email === 'member@example.test' ? account : null }, tokens);

  const success = await login.execute(' MEMBER@EXAMPLE.TEST ', 'correct password');
  assert.equal(success.kind, 'success');
  assert.deepEqual(success.user, { id: account.id, name: 'Judith Kerubo', email: 'member@example.test', role: 'MEMBER', active: true });
  assert.equal(success.user.passwordHash, undefined);
  assert.equal(success.user.authVersion, undefined);
  assert.deepEqual(await tokens.verify(success.accessToken), { userId: account.id, authVersion: 3 });
  assert.deepEqual(await login.execute('member@example.test', 'wrong password'), { kind: 'invalid' });
  assert.deepEqual(await login.execute('missing@example.test', 'correct password'), { kind: 'invalid' });
  account.active = false;
  assert.deepEqual(await login.execute('member@example.test', 'correct password'), { kind: 'invalid' });
  assert.deepEqual(await login.execute('', 'correct password'), { kind: 'invalid' });
  assert.deepEqual(await login.execute('member@example.test', 'x'.repeat(1025)), { kind: 'invalid' });
});

test('login does not disguise database errors as invalid credentials', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Login } = await import('../dist/auth/login.js');
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const login = await Login.create({ findByEmail: async () => { throw new Error('account store unavailable'); } }, tokens);
  await assert.rejects(login.execute('member@example.test', 'password'), /account store unavailable/);
});
