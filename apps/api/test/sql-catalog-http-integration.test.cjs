const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('catalog HTTP routes use authenticated roles and transactional SQL stores', async () => {
  await import('reflect-metadata');
  const { PGlite } = await import('@electric-sql/pglite');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { Login } = await import('../dist/auth/login.js');
  const { Registration } = await import('../dist/auth/registration.js');
  const { LoginRateLimit } = await import('../dist/auth/login-rate-limit.js');
  const { SqlLoginRateLimitStore } = await import('../dist/auth/sql-login-rate-limit-store.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { AuthController, LOGIN, REGISTRATION, LOGIN_RATE_LIMIT } = await import('../dist/auth/auth.controller.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { LocationsController, LOCATION_STORE } = await import('../dist/locations/locations.controller.js');
  const { ResourcesController, RESOURCE_STORE } = await import('../dist/resources/resources.controller.js');
  const { SqlLocationStore } = await import('../dist/locations/sql-location-store.js');
  const { SqlResourceStore } = await import('../dist/resources/sql-resource-store.js');
  const { configureApp } = await import('../dist/configure-app.js');
  const db = new PGlite();
  let app;
  try {
    for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql', 'auth-rate-limits.draft.sql', 'catalog-schema.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const accounts = new SqlAccountStore(db);
    const registration = new Registration(accounts);
    await new AdminBootstrap(new SqlAdminStore(transactions)).execute(
      { displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'admin passphrase safe' }, 'CREATE_FIRST_ADMIN',
    );
    const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
    const login = await Login.create(accounts, tokens);
    const limiter = new LoginRateLimit(new SqlLoginRateLimitStore(transactions), randomBytes(32).toString('base64url'));
    class TestModule {}
    Module({ controllers: [AuthController, LocationsController, ResourcesController], providers: [AccessGuard,
      { provide: AUTHORIZATION, useValue: new Authorization(tokens, accounts) },
      { provide: LOGIN, useValue: login }, { provide: REGISTRATION, useValue: registration },
      { provide: LOGIN_RATE_LIMIT, useValue: limiter },
      { provide: LOCATION_STORE, useValue: new SqlLocationStore(db, transactions) },
      { provide: RESOURCE_STORE, useValue: new SqlResourceStore(db, transactions) },
    ] })(TestModule);
    app = await NestFactory.create(TestModule, { logger: false });
    configureApp(app, 'http://localhost:5173');
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (route, method = 'GET', token, body) => fetch(`http://127.0.0.1:${port}/api/v1/${route}`, {
      method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const memberInput = { displayName: 'Peter Onyango', email: 'peter@example.test', password: 'member passphrase safe' };
    assert.equal((await request('auth/register', 'POST', null, memberInput)).status, 202);
    const adminLogin = await request('auth/login', 'POST', null, { email: 'judith@example.test', password: 'admin passphrase safe' });
    const memberLogin = await request('auth/login', 'POST', null, { email: memberInput.email, password: memberInput.password });
    assert.equal(adminLogin.status, 200);
    assert.equal(memberLogin.status, 200);
    const adminToken = (await adminLogin.json()).accessToken;
    const memberToken = (await memberLogin.json()).accessToken;
    const locationInput = { name: 'Nairobi Hub', timezone: 'Africa/Nairobi' };
    assert.equal((await request('locations', 'POST', memberToken, locationInput)).status, 403);
    const createdLocation = await request('locations', 'POST', adminToken, locationInput);
    assert.equal(createdLocation.status, 201);
    const location = await createdLocation.json();
    const resourceInput = { locationId: location.id, name: 'Desk 1', type: 'DESK' };
    assert.equal((await request('resources', 'POST', memberToken, resourceInput)).status, 403);
    const createdResource = await request('resources', 'POST', adminToken, resourceInput);
    assert.equal(createdResource.status, 201);
    const resource = await createdResource.json();
    assert.equal(resource.location.name, 'Nairobi Hub');
    assert.equal(resource.location.timezone, 'Africa/Nairobi');
    const list = await request('resources', 'GET', memberToken);
    assert.equal(list.status, 200);
    assert.equal((await list.json()).items[0].id, resource.id);
    const detail = await request(`resources/${resource.id}`, 'GET', memberToken);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).location.active, true);
    assert.equal((await request('resources/availability', 'GET', memberToken)).status, 503);
    assert.equal((await request(`resources/${resource.id}`, 'DELETE', adminToken)).status, 200);
    const events = (await db.query('SELECT payload FROM catalog_outbox_events ORDER BY created_at, event_id')).rows;
    assert.equal(events.length, 2);
    assert.ok(events.every(event => event.payload.resourceId === resource.id));
    assert.equal((await request('locations')).status, 401);
  } finally {
    if (app) await app.close();
    await db.close();
  }
});
