const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('resource HTTP routes apply role and input checks with a fake store', async () => {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { ResourcesController, RESOURCE_STORE } = await import('../dist/resources/resources.controller.js');
  const { AvailabilityUnavailableError } = await import('../dist/resources/availability-unavailable.js');
  const adminId = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const memberId = '60e979a8-2570-4bb7-ad55-dce5a208e336';
  const resourceId = '839e2968-c8fa-4144-a84a-47225a55d0d3';
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const adminToken = await tokens.issue({ userId: adminId, authVersion: 0 });
  const memberToken = await tokens.issue({ userId: memberId, authVersion: 0 });
  const accounts = new Map([
    [adminId, { id: adminId, role: 'ADMIN', active: true, authVersion: 0 }],
    [memberId, { id: memberId, role: 'MEMBER', active: true, authVersion: 0 }],
  ]);
  const authorization = new Authorization(tokens, { findById: async id => accounts.get(id) ?? null });
  let current = null;
  let availabilityCalls = 0;
  let availabilityUnavailable = false;
  const page = () => ({ items: current ? [current] : [], total: current ? 1 : 0 });
  const store = {
    list: async () => page(),
    availability: async () => { availabilityCalls++; if (availabilityUnavailable) throw new AvailabilityUnavailableError(); return { items: current ? [{ resource: current, status: 'AVAILABLE', nextChangeAt: null, privateInfo: 'hidden' }] : [], total: current ? 1 : 0 }; },
    find: async id => id === resourceId ? current : null,
    create: async (actor, input) => {
      assert.equal(actor.id, adminId);
      current = { id: resourceId, ...input, status: 'ACTIVE', internal: 'private' };
      return { kind: 'ok', resource: current };
    },
    update: async (actor, id, input) => {
      assert.equal(actor.id, adminId);
      if (id !== resourceId || !current) return { kind: 'not-found' };
      current = { ...current, ...input };
      return { kind: 'ok', resource: current };
    },
  };
  class TestModule {}
  Module({ controllers: [ResourcesController], providers: [AccessGuard,
    { provide: AUTHORIZATION, useValue: authorization }, { provide: RESOURCE_STORE, useValue: store },
  ] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (path, method = 'GET', token, body) => fetch(`http://127.0.0.1:${port}/resources${path}`, {
      method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const input = { locationId: adminId, name: 'Desk 1', type: 'DESK' };
    assert.equal((await request('')).status, 401);
    assert.equal((await request('', 'POST', memberToken, input)).status, 403);
    assert.equal((await request('', 'POST', adminToken, { ...input, capacity: 0 })).status, 400);
    const created = await request('', 'POST', adminToken, input);
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id: resourceId, ...input, capacity: 1, amenities: [], status: 'ACTIVE' });
    assert.equal((await request('/availability?startsAt=2026-12-03T09:00:00Z&endsAt=2026-12-03T08:00:00Z', 'GET', memberToken)).status, 400);
    assert.equal(availabilityCalls, 0);
    const available = await request('/availability?startsAt=2026-12-03T09:00:00Z&endsAt=2026-12-03T10:00:00Z', 'GET', memberToken);
    assert.equal(available.status, 200);
    assert.equal(availabilityCalls, 1);
    const snapshot = (await available.json()).items[0];
    assert.equal(snapshot.status, 'AVAILABLE');
    assert.equal(snapshot.resource.internal, undefined);
    assert.equal(snapshot.privateInfo, undefined);
    assert.equal((await request('/availability?type=DESK&amenity=Power', 'GET', memberToken)).status, 200);
    availabilityUnavailable = true;
    assert.equal((await request('/availability', 'GET', memberToken)).status, 503);
    assert.equal((await request(`/${resourceId}`, 'PATCH', memberToken, { status: 'ARCHIVED' })).status, 403);
    const archived = await request(`/${resourceId}`, 'DELETE', adminToken);
    assert.equal(archived.status, 200);
    assert.equal((await archived.json()).status, 'ARCHIVED');
  } finally {
    await app.close();
  }
});
