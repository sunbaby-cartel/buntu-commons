const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

test('ticket HTTP routes authenticate users and internal service and prevent replay in a fake store', async () => {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { AccessTokens } = await import('../dist/auth/access-token.js');
  const { Authorization } = await import('../dist/auth/authorization.js');
  const { AccessGuard, AUTHORIZATION } = await import('../dist/auth/access.guard.js');
  const { InternalServiceGuard, INTERNAL_TICKET_SECRET } = await import('../dist/auth/internal-service.guard.js');
  const { ConnectionTickets, TicketIdentityInvalidError } = await import('../dist/auth/connection-tickets.js');
  const { ConnectionTicketsController, InternalTicketsController, CONNECTION_TICKETS } = await import('../dist/auth/connection-tickets.controller.js');
  const id = 'c4c96eb8-2a82-4c28-86e3-84bab8395413';
  const user = { id, role: 'MEMBER', active: true, authVersion: 0 };
  const tokens = new AccessTokens({ secret: randomBytes(32).toString('base64url'), issuer: 'test', audience: 'test', lifetimeSeconds: 900 });
  const userToken = await tokens.issue({ userId: id, authVersion: 0 });
  const internalSecret = randomBytes(32).toString('base64url');
  const rows = new Map();
  let createFailure;
  const store = {
    create: async row => { if (createFailure) throw createFailure; rows.set(row.hash, { ...row, used: false }); },
    consumeActive: async (hash, now) => {
      const row = rows.get(hash);
      if (!row || row.used || row.expiresAt <= now || !user.active || row.authVersion !== user.authVersion) return null;
      row.used = true;
      return { userId: row.userId };
    },
  };
  const tickets = new ConnectionTickets(store);
  const authorization = new Authorization(tokens, { findById: async () => user });
  assert.throws(() => new InternalServiceGuard('short'));
  class TestModule {}
  Module({ controllers: [ConnectionTicketsController, InternalTicketsController], providers: [AccessGuard, InternalServiceGuard,
    { provide: AUTHORIZATION, useValue: authorization }, { provide: CONNECTION_TICKETS, useValue: tickets },
    { provide: INTERNAL_TICKET_SECRET, useValue: internalSecret },
  ] })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });

  try {
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address();
    const post = (path, token, body) => fetch(`http://127.0.0.1:${port}/${path}`, {
      method: 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal((await post('auth/ws-ticket')).status, 401);
    createFailure = new TicketIdentityInvalidError();
    assert.equal((await post('auth/ws-ticket', userToken)).status, 401);
    createFailure = new Error('database unavailable');
    assert.equal((await post('auth/ws-ticket', userToken)).status, 500);
    createFailure = undefined;
    const issued = await post('auth/ws-ticket', userToken);
    assert.equal(issued.status, 200);
    assert.equal(issued.headers.get('cache-control'), 'no-store');
    const { ticket } = await issued.json();
    assert.equal((await post('internal/ws-tickets/consume', userToken, { ticket })).status, 401);
    assert.equal((await post('internal/ws-tickets/consume', randomBytes(32).toString('base64url'), { ticket })).status, 401);
    assert.equal((await post('internal/ws-tickets/consume', internalSecret, { ticket, extra: true })).status, 401);
    const success = await post('internal/ws-tickets/consume', internalSecret, { ticket });
    assert.equal(success.status, 200);
    const grant = await success.json();
    assert.equal(grant.userId, id);
    assert.ok(Date.parse(grant.connectionExpiresAt) > Date.now());
    assert.ok(Date.parse(grant.connectionExpiresAt) <= Date.now() + 60_000);
    assert.equal((await post('internal/ws-tickets/consume', internalSecret, { ticket })).status, 401);
    const next = await (await post('auth/ws-ticket', userToken)).json();
    user.authVersion = 1;
    assert.equal((await post('internal/ws-tickets/consume', internalSecret, { ticket: next.ticket })).status, 401);
  } finally {
    await app.close();
  }
});
