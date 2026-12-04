const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const http = require('node:http');

test('HTTP guard checks authentication, current roles and account-store failures', async () => {
  await import('reflect-metadata');
  const { Controller, Get, Module, Req, UseGuards } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { Roles } = await import('../dist/auth/roles.js');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');

  const userId = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const token = await tokens.issue({ userId, authVersion: 0 });
  let account = { id: userId, role: 'MEMBER', active: true, authVersion: 0, passwordHash: 'private' };
  let storeUnavailable = false;
  const authorization = new Authorization(tokens, { findById: async () => {
    if (storeUnavailable) throw new Error('database unavailable');
    return account;
  } });

  class TestController {
    member(req) { return req.user; }
    admin() { return { ok: true }; }
    missingRoles() { return { ok: true }; }
  }
  Controller('test')(TestController);
  UseGuards(AccessGuard)(TestController);
  const decorate = (name, path, roles) => {
    const descriptor = Object.getOwnPropertyDescriptor(TestController.prototype, name);
    Get(path)(TestController.prototype, name, descriptor);
    if (roles) Roles(...roles)(TestController.prototype, name, descriptor);
  };
  decorate('member', 'member', ['MEMBER', 'ADMIN']);
  decorate('admin', 'admin', ['ADMIN']);
  decorate('missingRoles', 'no-role', null);
  Req()(TestController.prototype, 'member', 0);
  class TestModule {}
  Module({ controllers: [TestController], providers: [AccessGuard, { provide: AUTHORIZATION, useValue: authorization }] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (path, header) => fetch(`http://127.0.0.1:${port}/test/${path}`, {
      headers: header === undefined ? {} : { authorization: header },
    });
    assert.equal((await request('member')).status, 401);
    assert.equal((await request('member', 'Basic abc')).status, 401);
    assert.equal((await request('member', 'Bearer invalid')).status, 401);
    const duplicateStatus = await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: '/test/member',
        headers: ['Host', `127.0.0.1:${port}`, 'Authorization', `Bearer ${token}`, 'Authorization', `Bearer ${token}`],
      }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(duplicateStatus, 401);
    assert.equal((await request('no-role', `Bearer ${token}`)).status, 403);
    assert.equal((await request('admin', `Bearer ${token}`)).status, 403);
    const allowed = await request('member', `Bearer ${token}`);
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { id: userId, role: 'MEMBER', authVersion: 0 });
    account = { ...account, active: false };
    assert.equal((await request('member', `Bearer ${token}`)).status, 401);
    account = { ...account, active: true, role: 'ADMIN' };
    assert.equal((await request('admin', `Bearer ${token}`)).status, 200);
    storeUnavailable = true;
    const outage = await request('admin', `Bearer ${token}`);
    assert.equal(outage.status, 500);
    assert.equal(JSON.stringify(await outage.json()).includes('database unavailable'), false);
  } finally {
    await app.close();
  }
});
