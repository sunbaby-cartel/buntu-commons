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
import { AuthController, LOGIN, REGISTRATION, LOGIN_RATE_LIMIT } from '../dist/auth/auth.controller.js';
import { Login } from '../dist/auth/login.js';
import { LoginRateLimit } from '../dist/auth/login-rate-limit.js';
import { SqlLoginRateLimitStore } from '../dist/auth/sql-login-rate-limit-store.js';
import { Registration } from '../dist/auth/registration.js';
import { Roles } from '../dist/auth/roles.js';
import { SqlAccountStore } from '../dist/users/sql-account-store.js';
import { SqlAdminStore } from '../dist/users/sql-admin-store.js';
import { SqlAccountDirectory } from '../dist/users/sql-account-directory.js';
import { AccountAdministration } from '../dist/users/account-administration.js';
import { AdminBootstrap } from '../dist/users/admin-bootstrap.js';
import { UsersController, ACCOUNT_ADMINISTRATION, ACCOUNT_DIRECTORY } from '../dist/users/users.controller.js';
import { LocationsController, LOCATION_STORE } from '../dist/locations/locations.controller.js';
import { ResourcesController, RESOURCE_STORE } from '../dist/resources/resources.controller.js';
import { SqlLocationStore } from '../dist/locations/sql-location-store.js';
import { SqlResourceStore } from '../dist/resources/sql-resource-store.js';
import { SqlBookingAvailability } from '../dist/resources/sql-booking-availability.js';

const portText = process.env.BUNTU_DEMO_PORT ?? '3101';
if (!/^(0|[1-9][0-9]{0,4})$/.test(portText) || Number(portText) > 65535) {
  throw new Error('BUNTU_DEMO_PORT must be a valid port number');
}
const catalogEnabled = process.env.BUNTU_DEMO_ENABLE_CATALOG === '1';
const availabilityEnabled = process.env.BUNTU_DEMO_ENABLE_AVAILABILITY === '1';
if (process.env.BUNTU_DEMO_ENABLE_CATALOG && !['0', '1'].includes(process.env.BUNTU_DEMO_ENABLE_CATALOG)) {
  throw new Error('BUNTU_DEMO_ENABLE_CATALOG must be 0 or 1');
}
if (catalogEnabled && (!process.env.BUNTU_DEMO_ADMIN_EMAIL || !process.env.BUNTU_DEMO_ADMIN_PASSWORD)) {
  throw new Error('Catalog demo requires a sample administrator email and password');
}
if (process.env.BUNTU_DEMO_ENABLE_AVAILABILITY && !['0', '1'].includes(process.env.BUNTU_DEMO_ENABLE_AVAILABILITY)) {
  throw new Error('BUNTU_DEMO_ENABLE_AVAILABILITY must be 0 or 1');
}
if (availabilityEnabled && !catalogEnabled) throw new Error('Availability demo requires catalog mode');

const db = new PGlite();
let app;
try {
  const schema = await readFile(new URL('../../../docs/proposals/account-schema.draft.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  await db.exec(await readFile(new URL('../../../docs/proposals/auth-rate-limits.draft.sql', import.meta.url), 'utf8'));
  const accounts = new SqlAccountStore(db);
  const tokens = new AccessTokens({
    secret: randomBytes(32).toString('base64url'), issuer: 'buntu-local-demo',
    audience: 'buntu-local-demo', lifetimeSeconds: 900,
  });
  const authorization = new Authorization(tokens, accounts);
  const registration = new Registration(accounts);
  const login = await Login.create(accounts, tokens);
  const transactions = { withTransaction: fn => db.transaction(fn) };
  const loginRateLimit = new LoginRateLimit(new SqlLoginRateLimitStore(transactions), randomBytes(32).toString('base64url'));

  class DemoProfileController {
    profile(request) { return { id: request.user.id, role: request.user.role }; }
  }
  Controller('demo/profile')(DemoProfileController);
  UseGuards(AccessGuard)(DemoProfileController);
  Roles('MEMBER', 'STAFF', 'ADMIN')(DemoProfileController);
  Get()(DemoProfileController.prototype, 'profile', Object.getOwnPropertyDescriptor(DemoProfileController.prototype, 'profile'));
  Req()(DemoProfileController.prototype, 'profile', 0);
  const controllers = [AuthController, DemoProfileController];
  const providers = [AccessGuard,
    { provide: AUTHORIZATION, useValue: authorization }, { provide: LOGIN, useValue: login },
    { provide: REGISTRATION, useValue: registration }, { provide: LOGIN_RATE_LIMIT, useValue: loginRateLimit },
  ];
  if (catalogEnabled) {
    for (const file of ['account-audit.draft.sql', 'catalog-schema.draft.sql']) {
      await db.exec(await readFile(new URL(`../../../docs/proposals/${file}`, import.meta.url), 'utf8'));
    }
    if (availabilityEnabled) {
      await db.exec(await readFile(new URL('../../../docs/proposals/booking-availability.draft.sql', import.meta.url), 'utf8'));
    }
    const adminStore = new SqlAdminStore(transactions);
    const result = await new AdminBootstrap(adminStore).execute({
      displayName: 'Judith Kerubo', email: process.env.BUNTU_DEMO_ADMIN_EMAIL,
      password: process.env.BUNTU_DEMO_ADMIN_PASSWORD,
    }, 'CREATE_FIRST_ADMIN');
    if (result.kind !== 'created') throw new Error('Invalid sample administrator details');
    controllers.push(UsersController, LocationsController, ResourcesController);
    providers.push(
      { provide: ACCOUNT_ADMINISTRATION, useValue: new AccountAdministration(adminStore) },
      { provide: ACCOUNT_DIRECTORY, useValue: new SqlAccountDirectory(transactions) },
      { provide: LOCATION_STORE, useValue: new SqlLocationStore(db, transactions) },
      { provide: RESOURCE_STORE, useValue: new SqlResourceStore(db, transactions, availabilityEnabled ? new SqlBookingAvailability(db) : undefined) },
    );
  }
  class DemoModule {}
  Module({ controllers, providers })(DemoModule);
  app = await NestFactory.create(DemoModule, { logger: false });
  configureApp(app, 'http://localhost:5173');
  await app.listen(Number(portText), '127.0.0.1');
  process.stdout.write(`Temporary authentication demo listening at ${await app.getUrl()}/api/v1\n`);
  process.stdout.write('In-memory demo only: data and tokens disappear when the process stops.\n');
  if (catalogEnabled) process.stdout.write('Catalog and sample administrator are enabled for this local demo.\n');
  if (availabilityEnabled) process.stdout.write('Draft availability is enabled for the temporary demo database only.\n');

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
