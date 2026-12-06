const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('authentication HTTP endpoints validate input and do not disclose credentials', async () => {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AuthController, LOGIN, REGISTRATION, LOGIN_RATE_LIMIT } = await import('../dist/auth/auth.controller.js');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Login } = await import('../dist/auth/login.js');
  const { Registration } = await import('../dist/auth/registration.js');
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const rows = new Map();
  let unavailable = false;
  let limited = false;
  let limitUnavailable = false;
  const registration = new Registration({ createMember: async data => {
    if (unavailable) throw new Error('internal database details');
    if (rows.has(data.email)) return 'duplicate';
    rows.set(data.email, { ...data, name: data.displayName, role: 'MEMBER', id: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', active: true, authVersion: 0 });
    return 'created';
  } });
  const login = await Login.create({ findByEmail: async email => {
    if (unavailable) throw new Error('internal database details');
    return rows.get(email) ?? null;
  } }, tokens);
  class TestModule {}
  Module({ controllers: [AuthController], providers: [
    { provide: LOGIN, useValue: login }, { provide: REGISTRATION, useValue: registration },
    { provide: LOGIN_RATE_LIMIT, useValue: { consume: async () => {
      if (limitUnavailable) throw new Error('limit store unavailable');
      return { allowed: !limited, retryAfterSeconds: limited ? 30 : 0 };
    } } },
  ] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const post = (path, body) => fetch(`http://127.0.0.1:${port}/auth/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const input = { displayName: 'Judith Kerubo', email: 'member@example.test', password: 'a long passphrase' };
    const created = await post('register', input);
    assert.equal(created.status, 202);
    assert.equal(created.headers.get('cache-control'), 'no-store');
    const createdBody = await created.json();
    const duplicate = await post('register', input);
    assert.equal(duplicate.status, 202);
    assert.deepEqual(await duplicate.json(), createdBody);
    assert.equal((await post('register', { ...input, role: 'ADMIN' })).status, 400);
    assert.equal((await post('login', { email: input.email, password: input.password, role: 'ADMIN' })).status, 400);
    const wrong = await post('login', { email: input.email, password: 'wrong password' });
    const missing = await post('login', { email: 'missing@example.test', password: 'wrong password' });
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), await missing.json());
    const successful = await post('login', { email: input.email, password: input.password });
    assert.equal(successful.status, 200);
    assert.equal(successful.headers.get('cache-control'), 'no-store');
    const body = await successful.json();
    assert.deepEqual(Object.keys(body).sort(), ['accessToken', 'user']);
    assert.deepEqual(body.user, { id: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', name: 'Judith Kerubo', email: input.email, role: 'MEMBER', active: true });
    assert.equal(body.user.passwordHash, undefined);
    assert.equal(body.user.authVersion, undefined);
    assert.equal((await tokens.verify(body.accessToken)).userId, 'c4c96eb8-2a82-4c28-86e3-84bab8395413');
    limited = true;
    const throttled = await post('login', { email: input.email, password: input.password });
    assert.equal(throttled.status, 429);
    assert.equal(throttled.headers.get('retry-after'), '30');
    limited = false;
    limitUnavailable = true;
    assert.equal((await post('login', { email: input.email, password: input.password })).status, 500);
    limitUnavailable = false;
    unavailable = true;
    const failure = await post('login', { email: input.email, password: input.password });
    assert.equal(failure.status, 500);
    assert.equal(JSON.stringify(await failure.json()).includes('internal database details'), false);
  } finally {
    await app.close();
  }
});
