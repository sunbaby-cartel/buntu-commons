const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('account administration HTTP routes require admin and never expose password hashes', async () => {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const { UsersController, ACCOUNT_ADMINISTRATION, ACCOUNT_DIRECTORY } = await import('../dist/users/users.controller.js');
  const adminId = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const memberId = '60e979a8-2570-4bb7-ad55-dce5a208e336';
  const rows = new Map([
    [adminId, { id: adminId, displayName: 'Judith Kerubo', email: 'admin@example.test', role: 'ADMIN', active: true, authVersion: 0, passwordHash: 'private-admin' }],
    [memberId, { id: memberId, displayName: 'Peter Onyango', email: 'member@example.test', role: 'MEMBER', active: true, authVersion: 0, passwordHash: 'private-member' }],
  ]);
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const adminToken = await tokens.issue({ userId: adminId, authVersion: 0 });
  const memberToken = await tokens.issue({ userId: memberId, authVersion: 0 });
  const authorization = new Authorization(tokens, { findById: async id => rows.get(id) ?? null });
  const audit = [];
  const tx = {
    findAccount: async id => rows.get(id) ?? null,
    countActiveAdministrators: async () => [...rows.values()].filter(row => row.role === 'ADMIN' && row.active).length,
    updateAccount: async (id, value) => { const updated = { ...rows.get(id), ...value }; rows.set(id, updated); return updated; },
    recordAudit: async item => { audit.push(item); },
  };
  const administration = new AccountAdministration({ withAdminMutationLock: async fn => fn(tx) });
  const directory = { list: async actor => actor.id === adminId
    ? { kind: 'ok', items: [...rows.values()], total: rows.size }
    : { kind: 'forbidden' } };
  class TestModule {}
  Module({ controllers: [UsersController], providers: [AccessGuard,
    { provide: AUTHORIZATION, useValue: authorization },
    { provide: ACCOUNT_ADMINISTRATION, useValue: administration },
    { provide: ACCOUNT_DIRECTORY, useValue: directory },
  ] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (path, method = 'GET', token, body) => fetch(`http://127.0.0.1:${port}/users${path}`, {
      method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal((await request('')).status, 401);
    assert.equal((await request('', 'GET', memberToken)).status, 403);
    const list = await request('?page=1&pageSize=10', 'GET', adminToken);
    assert.equal(list.status, 200);
    assert.equal(list.headers.get('cache-control'), 'no-store');
    const data = await list.json();
    assert.equal(data.total, 2);
    assert.deepEqual(Object.keys(data.items[0]), ['id', 'name', 'displayName', 'email', 'role', 'active']);
    assert.equal(data.items[0].name, data.items[0].displayName);
    assert.equal(JSON.stringify(data).includes('private-'), false);
    assert.equal((await request('?page=0', 'GET', adminToken)).status, 400);
    assert.equal((await request(`/${memberId}`, 'PATCH', memberToken, { role: 'ADMIN' })).status, 403);
    assert.equal((await request(`/${memberId}`, 'PATCH', adminToken, { role: 'ADMIN', passwordHash: 'x' })).status, 400);
    assert.equal((await request(`/${adminId}`, 'PATCH', adminToken, { active: false })).status, 409);
    const update = await request(`/${memberId}`, 'PATCH', adminToken, { active: false });
    assert.equal(update.status, 200);
    assert.deepEqual(await update.json(), { id: memberId, role: 'MEMBER', active: false });
    assert.equal(audit.length, 1);
    assert.equal((await request('', 'GET', memberToken)).status, 401);
  } finally {
    await app.close();
  }
});
