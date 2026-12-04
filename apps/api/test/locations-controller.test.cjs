const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('location HTTP routes validate requests and enforce explicit roles with a fake store', async () => {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { LocationsController, LOCATION_STORE } = await import('../dist/locations/locations.controller.js');
  const adminId = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const memberId = '60e979a8-2570-4bb7-ad55-dce5a208e336';
  const locationId = '839e2968-c8fa-4144-a84a-47225a55d0d3';
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const adminToken = await tokens.issue({ userId: adminId, authVersion: 0 });
  const memberToken = await tokens.issue({ userId: memberId, authVersion: 0 });
  const accounts = new Map([
    [adminId, { id: adminId, role: 'ADMIN', active: true, authVersion: 0 }],
    [memberId, { id: memberId, role: 'MEMBER', active: true, authVersion: 0 }],
  ]);
  const authorization = new Authorization(tokens, { findById: async id => accounts.get(id) ?? null });
  let current = null;
  const store = {
    list: async () => ({ items: current ? [current] : [], total: current ? 1 : 0 }),
    find: async id => id === locationId ? current : null,
    create: async (actor, input) => {
      assert.equal(actor.id, adminId);
      current = { id: locationId, ...input, active: true, internal: 'private' };
      return { kind: 'ok', location: current };
    },
    update: async (actor, id, input) => {
      assert.equal(actor.id, adminId);
      if (id !== locationId || !current) return { kind: 'not-found' };
      current = { ...current, ...input };
      return { kind: 'ok', location: current };
    },
  };
  class TestModule {}
  Module({ controllers: [LocationsController], providers: [AccessGuard,
    { provide: AUTHORIZATION, useValue: authorization }, { provide: LOCATION_STORE, useValue: store },
  ] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (path, method = 'GET', token, body) => fetch(`http://127.0.0.1:${port}/locations${path}`, {
      method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal((await request('')).status, 401);
    assert.equal((await request('', 'POST', memberToken, { name: 'Nairobi Hub', timezone: 'Africa/Nairobi' })).status, 403);
    assert.equal((await request('', 'POST', adminToken, { name: 'Hub', timezone: 'Bad/Zone' })).status, 400);
    assert.equal((await request('', 'POST', adminToken, { name: 'Hub', timezone: 'UTC', active: true })).status, 400);
    const created = await request('', 'POST', adminToken, { name: ' Nairobi Hub ', timezone: 'Africa/Nairobi' });
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id: locationId, name: 'Nairobi Hub', timezone: 'Africa/Nairobi', active: true });
    const list = await request('?page=1&pageSize=10', 'GET', memberToken);
    assert.equal(list.status, 200);
    assert.deepEqual(await list.json(), { items: [{ id: locationId, name: 'Nairobi Hub', timezone: 'Africa/Nairobi', active: true }], total: 1, page: 1, pageSize: 10 });
    assert.equal((await request('?page=0', 'GET', memberToken)).status, 400);
    assert.equal((await request('/bad-id', 'GET', memberToken)).status, 400);
    assert.equal((await request(`/${locationId}`, 'PATCH', adminToken, {})).status, 400);
    const archived = await request(`/${locationId}`, 'DELETE', adminToken);
    assert.equal(archived.status, 200);
    assert.equal((await archived.json()).active, false);
  } finally {
    await app.close();
  }
});
