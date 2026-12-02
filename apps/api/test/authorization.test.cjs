const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('protected access uses the current account role and rejects revoked sessions', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const id = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const token = await tokens.issue({ userId: id, authVersion: 0 });
  let account = { id, active: true, role: 'ADMIN', authVersion: 0, passwordHash: 'private' };
  const auth = new Authorization(tokens, { findById: async () => account });

  assert.equal((await auth.decide(token, ['ADMIN'])).kind, 'allowed');
  assert.equal((await auth.decide(token, ['ADMIN'])).account.passwordHash, undefined);
  account = { ...account, role: 'MEMBER' };
  assert.equal((await auth.decide(token, ['ADMIN'])).kind, 'forbidden');
  assert.equal((await auth.decide(token, ['MEMBER'])).kind, 'allowed');
  assert.equal((await auth.decide(token, [])).kind, 'forbidden');
  account = { ...account, active: false };
  assert.equal((await auth.decide(token, ['MEMBER'])).kind, 'unauthenticated');
  account = { ...account, active: true, authVersion: 1 };
  assert.equal((await auth.decide(token, ['MEMBER'])).kind, 'unauthenticated');
  account = null;
  assert.equal((await auth.decide(token, ['MEMBER'])).kind, 'unauthenticated');
  assert.equal((await auth.decide('invalid', ['MEMBER'])).kind, 'unauthenticated');
});

test('account store failures propagate instead of masquerading as bad tokens', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const token = await tokens.issue({ userId: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', authVersion: 0 });
  const auth = new Authorization(tokens, { findById: async () => { throw new Error('account store unavailable'); } });
  await assert.rejects(auth.decide(token, ['MEMBER']), /account store unavailable/);
});
