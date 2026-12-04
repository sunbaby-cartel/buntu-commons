const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { randomBytes } = require('node:crypto');
const path = require('node:path');

test('registration, login and protected access use a disposable PostgreSQL database', async () => {
  await import('reflect-metadata');
  const { PGlite } = await import('@electric-sql/pglite');
  const { Controller, Get, Module, Req, UseGuards } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { configureApp } = await import('../dist/configure-app.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { Registration } = await import('../dist/auth/registration.js');
  const { Login } = await import('../dist/auth/login.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { Roles } = await import('../dist/auth/roles.js');
  const { AuthController, LOGIN, REGISTRATION, LOGIN_RATE_LIMIT } = await import('../dist/auth/auth.controller.js');
  const { LoginRateLimit } = await import('../dist/auth/login-rate-limit.js');
  const { SqlLoginRateLimitStore } = await import('../dist/auth/sql-login-rate-limit-store.js');
  const { verifyPassword } = await import('../dist/auth/password.js');
  const db = new PGlite();
  let app;

  try {
    // This proposal is applied only to an in-memory database created by this test.
    const draft = await readFile(path.join(__dirname, '../../../docs/proposals/account-schema.draft.sql'), 'utf8');
    await db.exec(draft);
    await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals/auth-rate-limits.draft.sql'), 'utf8'));
    const accounts = new SqlAccountStore(db);
    const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
    const authorization = new Authorization(tokens, accounts);
    const registration = new Registration(accounts);
    const login = await Login.create(accounts, tokens);
    const rateLimit = new LoginRateLimit(new SqlLoginRateLimitStore({ withTransaction: fn => db.transaction(fn) }), randomBytes(32).toString('base64url'));

    class ProfileController { profile(request) { return { id: request.user.id, role: request.user.role }; } }
    Controller('profile')(ProfileController);
    UseGuards(AccessGuard)(ProfileController);
    Roles('MEMBER', 'STAFF', 'ADMIN')(ProfileController);
    const descriptor = Object.getOwnPropertyDescriptor(ProfileController.prototype, 'profile');
    Get()(ProfileController.prototype, 'profile', descriptor);
    Req()(ProfileController.prototype, 'profile', 0);
    class TestModule {}
    Module({ controllers: [AuthController, ProfileController], providers: [AccessGuard,
      { provide: LOGIN, useValue: login }, { provide: REGISTRATION, useValue: registration },
      { provide: AUTHORIZATION, useValue: authorization }, { provide: LOGIN_RATE_LIMIT, useValue: rateLimit },
    ] })(TestModule);
    app = await NestFactory.create(TestModule, { logger: false });
    configureApp(app, 'http://localhost:5173');
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const post = (route, body) => fetch(`http://127.0.0.1:${port}/api/v1/${route}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const input = { displayName: 'Judith Kerubo', email: 'Judith@example.test', password: 'a long passphrase' };
    assert.equal((await post('auth/register', { ...input, role: 'ADMIN' })).status, 400);
    assert.equal((await post('auth/register', input)).status, 202);
    assert.equal((await post('auth/register', input)).status, 202);
    const { rows } = await db.query('SELECT id, email, password_hash, role, active FROM accounts');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].email, 'judith@example.test');
    assert.equal(rows[0].role, 'MEMBER');
    assert.equal(rows[0].active, true);
    assert.notEqual(rows[0].password_hash, input.password);
    assert.equal(await verifyPassword(input.password, rows[0].password_hash), true);
    assert.equal(await accounts.findByEmail("' OR TRUE --"), null);
    assert.equal((await post('auth/login', { email: input.email, password: 'wrong password' })).status, 401);
    const response = await post('auth/login', { email: input.email, password: input.password });
    assert.equal(response.status, 200);
    const { accessToken } = await response.json();
    const profile = () => fetch(`http://127.0.0.1:${port}/api/v1/profile`, { headers: { authorization: `Bearer ${accessToken}` } });
    const allowed = await profile();
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { id: rows[0].id, role: 'MEMBER' });
    await db.query('UPDATE accounts SET active = FALSE, auth_version = auth_version + 1 WHERE id = $1', [rows[0].id]);
    assert.equal((await profile()).status, 401);
    for (let i = 0; i < 3; i++) {
      assert.equal((await post('auth/login', { email: input.email, password: 'wrong password' })).status, 401);
    }
    const limited = await post('auth/login', { email: input.email, password: 'wrong password' });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
  } finally {
    if (app) await app.close();
    await db.close();
  }
});
