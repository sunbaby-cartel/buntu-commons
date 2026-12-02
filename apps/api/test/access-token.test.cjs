const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

const identity = { userId: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', authVersion: 2 };
const config = () => ({ secret: randomBytes(32).toString('base64url'), issuer: 'test-api', audience: 'test-client', lifetimeSeconds: 900 });

test('valid access tokens round-trip without exposing role or password', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const tokens = new AccessTokens(config());
  const token = await tokens.issue(identity);
  assert.deepEqual(await tokens.verify(token), identity);
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  assert.equal(payload.role, undefined);
  assert.equal(payload.password, undefined);
});

test('wrong signing key, issuer, audience and altered tokens are rejected', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const settings = config();
  const tokens = new AccessTokens(settings);
  const token = await tokens.issue(identity);
  await assert.rejects(new AccessTokens(config()).verify(token));
  await assert.rejects(new AccessTokens({ ...settings, issuer: 'other' }).verify(token));
  await assert.rejects(new AccessTokens({ ...settings, audience: 'other' }).verify(token));
  const parts = token.split('.');
  parts[1] = Buffer.from('{"sub":"tampered"}').toString('base64url');
  await assert.rejects(tokens.verify(parts.join('.')));
});

test('expired, wrongly typed, incomplete or excessive-lifetime tokens are rejected', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { SignJWT } = await import('jose');
  const settings = config();
  const tokens = new AccessTokens(settings);
  const key = Buffer.from(settings.secret, 'base64url');
  const sign = (payload, type = 'at+jwt') => new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: type })
    .setIssuer(settings.issuer).setAudience(settings.audience).sign(key);
  const now = Math.floor(Date.now() / 1000);
  for (const payload of [
    { sub: identity.userId, ver: 0, iat: now - 20, exp: now - 1 },
    { sub: identity.userId, ver: 0, iat: now, exp: now + 901 },
    { sub: identity.userId, iat: now, exp: now + 60 },
    { sub: identity.userId, ver: -1, iat: now, exp: now + 60 },
    { sub: 'not-a-uuid', ver: 0, iat: now, exp: now + 60 },
  ]) await assert.rejects(tokens.verify(await sign(payload)));
  await assert.rejects(tokens.verify(await sign({ sub: identity.userId, ver: 0, iat: now, exp: now + 60 }, 'JWT')));
  await assert.rejects(tokens.verify('x'.repeat(4097)));
});

test('rejects unsafe configuration and invalid identities', async () => {
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const settings = config();
  for (const bad of [
    { ...settings, secret: 'short' }, { ...settings, secret: 'not base64!' },
    { ...settings, issuer: '' }, { ...settings, audience: ' ' },
    { ...settings, lifetimeSeconds: 0 }, { ...settings, lifetimeSeconds: 901 },
  ]) assert.throws(() => new AccessTokens(bad));
  const tokens = new AccessTokens(settings);
  await assert.rejects(tokens.issue({ userId: 'bad', authVersion: 0 }));
  await assert.rejects(tokens.issue({ ...identity, authVersion: -1 }));
});
