import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { Controller, Get, Module, Req, UseGuards } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PGlite } from '@electric-sql/pglite';
import { configureApp } from '../dist/configure-app.js';
import { AccessTokens } from '../dist/auth/access-token.js';
import { Authorization } from '../dist/auth/authorization.js';
import { AccessGuard, AUTHORIZATION } from '../dist/auth/access.guard.js';
import { AuthController, LOGIN, REGISTRATION } from '../dist/auth/auth.controller.js';
import { Login } from '../dist/auth/login.js';
import { Registration } from '../dist/auth/registration.js';
import { Roles } from '../dist/auth/roles.js';
import { SqlAccountStore } from '../dist/users/sql-account-store.js';

const portText = process.env.BUNTU_DEMO_PORT ?? '3101';
if (!/^(0|[1-9][0-9]{0,4})$/.test(portText) || Number(portText) > 65535) {
  throw new Error('BUNTU_DEMO_PORT must be a valid port number');
}

const db = new PGlite();
let app;
try {
  const schema = await readFile(new URL('../../../docs/proposals/account-schema.draft.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  const accounts = new SqlAccountStore(db);
  const tokens = new AccessTokens({
    secret: randomBytes(32).toString('base64url'), issuer: 'buntu-local-demo',
    audience: 'buntu-local-demo', lifetimeSeconds: 900,
  });
  const authorization = new Authorization(tokens, accounts);
  const registration = new Registration(accounts);
  const login = await Login.create(accounts, tokens);

  class DemoProfileController {
    profile(request) { return { id: request.user.id, role: request.user.role }; }
  }
  Controller('demo/profile')(DemoProfileController);
  UseGuards(AccessGuard)(DemoProfileController);
  Roles('MEMBER', 'STAFF', 'ADMIN')(DemoProfileController);
  Get()(DemoProfileController.prototype, 'profile', Object.getOwnPropertyDescriptor(DemoProfileController.prototype, 'profile'));
  Req()(DemoProfileController.prototype, 'profile', 0);
  class DemoModule {}
  Module({ controllers: [AuthController, DemoProfileController], providers: [AccessGuard,
    { provide: AUTHORIZATION, useValue: authorization }, { provide: LOGIN, useValue: login },
    { provide: REGISTRATION, useValue: registration },
  ] })(DemoModule);
  app = await NestFactory.create(DemoModule, { logger: false });
  configureApp(app, 'http://localhost:5173');
  await app.listen(Number(portText), '127.0.0.1');
  process.stdout.write(`Temporary authentication demo listening at ${await app.getUrl()}/api/v1\n`);
  process.stdout.write('In-memory demo only: data and tokens disappear when the process stops.\n');

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await app.close();
    await db.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  if (app) await app.close();
  await db.close();
  throw error;
}
