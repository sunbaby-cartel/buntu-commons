const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { randomBytes } = require('node:crypto');
const path = require('node:path');

test('administrator HTTP routes enforce roles using a disposable PostgreSQL database', async () => {
  await import('reflect-metadata');
  const { PGlite } = await import('@electric-sql/pglite');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { Registration } = await import('../dist/auth/registration.js');
  const { Login } = await import('../dist/auth/login.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { AuthController, LOGIN, REGISTRATION, LOGIN_RATE_LIMIT } = await import('../dist/auth/auth.controller.js');
  const { SqlAccountStore } = await import('../dist/users/sql-account-store.js');
  const { SqlAdminStore } = await import('../dist/users/sql-admin-store.js');
  const { SqlAccountDirectory } = await import('../dist/users/sql-account-directory.js');
  const { AccountAdministration } = await import('../dist/users/account-administration.js');
  const { AdminBootstrap } = await import('../dist/users/admin-bootstrap.js');
  const { UsersController, ACCOUNT_ADMINISTRATION, ACCOUNT_DIRECTORY } = await import('../dist/users/users.controller.js');
  const db = new PGlite();
  let app;
  try {
    for (const file of ['account-schema.draft.sql', 'account-audit.draft.sql']) {
      await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals', file), 'utf8'));
    }
    const transactions = { withTransaction: fn => db.transaction(fn) };
    const store = new SqlAdminStore(transactions);
    const accounts = new SqlAccountStore(db);
    const bootstrap = new AdminBootstrap(store);
    const registration = new Registration(accounts);
    const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
    const login = await Login.create(accounts, tokens);
    await bootstrap.execute({ displayName: 'Judith Kerubo', email: 'judith@example.test', password: 'admin passphrase safe' }, 'CREATE_FIRST_ADMIN');
    await registration.execute({ displayName: 'Peter Onyango', email: 'peter@example.test', password: 'member passphrase safe' });
    const adminToken = (await login.execute('judith@example.test', 'admin passphrase safe')).accessToken;
    const memberToken = (await login.execute('peter@example.test', 'member passphrase safe')).accessToken;
    const ids = (await db.query('SELECT id, email FROM accounts')).rows;
    const adminId = ids.find(row => row.email === 'judith@example.test').id;
    const memberId = ids.find(row => row.email === 'peter@example.test').id;
    class TestModule {}
    Module({ controllers: [AuthController, UsersController], providers: [AccessGuard,
      { provide: AUTHORIZATION, useValue: new Authorization(tokens, accounts) },
      { provide: LOGIN, useValue: login }, { provide: REGISTRATION, useValue: registration },
      { provide: LOGIN_RATE_LIMIT, useValue: { consume: async () => ({ allowed: true, retryAfterSeconds: 0 }) } },
      { provide: ACCOUNT_ADMINISTRATION, useValue: new AccountAdministration(store) },
      { provide: ACCOUNT_DIRECTORY, useValue: new SqlAccountDirectory(transactions) },
    ] })(TestModule);
    app = await NestFactory.create(TestModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const request = (route, method, token, body) => fetch(`http://127.0.0.1:${port}/${route}`, {
      method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal((await request('users', 'GET', memberToken)).status, 403);
    const list = await request('users?search=Peter', 'GET', adminToken);
    assert.equal(list.status, 200);
    const directory = await list.json();
    assert.equal(directory.total, 1);
    assert.equal(directory.items[0].email, 'peter@example.test');
    assert.equal(directory.items[0].name, 'Peter Onyango');
    assert.equal(directory.items[0].passwordHash, undefined);
    assert.equal((await request(`users/${adminId}`, 'PATCH', adminToken, { active: false })).status, 409);
    assert.equal((await request(`users/${memberId}`, 'PATCH', adminToken, { active: false })).status, 200);
    assert.equal((await request('users', 'GET', memberToken)).status, 401);
    const audit = (await db.query('SELECT action FROM account_audit_entries')).rows;
    assert.equal(audit.filter(row => row.action === 'account.updated').length, 1);
  } finally {
    if (app) await app.close();
    await db.close();
  }
});
