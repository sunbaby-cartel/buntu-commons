import { Module, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool } from "pg";
import { connectionConfig } from "../database/connection-config.js";
import { PostgresDatabase } from "../database/postgres-database.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { PrismaAccounts } from "./prisma-accounts.js";
import { AccessTokens } from "../auth/access-token.js";
import { Authorization } from "../auth/authorization.js";
import { AccessGuard, AUTHORIZATION } from "../auth/access.guard.js";
import {
  AuthController,
  LOGIN,
  REGISTRATION,
  LOGIN_RATE_LIMIT,
} from "../auth/auth.controller.js";
import { Login } from "../auth/login.js";
import { Registration } from "../auth/registration.js";
import { LoginRateLimit } from "../auth/login-rate-limit.js";
import { SqlLoginRateLimitStore } from "../auth/sql-login-rate-limit-store.js";
import { ConnectionTickets } from "../auth/connection-tickets.js";
import {
  CONNECTION_TICKETS,
  ConnectionTicketsController,
  InternalTicketsController,
} from "../auth/connection-tickets.controller.js";
import {
  InternalServiceGuard,
  INTERNAL_TICKET_SECRET,
} from "../auth/internal-service.guard.js";
@Injectable()
class RuntimeSqlDatabase extends PostgresDatabase implements OnModuleDestroy {
  private readonly ownedPool: Pool;
  constructor() {
    const pool = new Pool({
      ...connectionConfig(),
      max: process.env.VERCEL === "1" ? 1 : 2,
    });
    super(pool);
    this.ownedPool = pool;
  }
  async onModuleDestroy() {
    await this.ownedPool.end();
  }
}
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(name + " is required");
  return value;
}
@Module({
  imports: [PrismaModule],
  controllers: [
    AuthController,
    ConnectionTicketsController,
    InternalTicketsController,
  ],
  providers: [
    PrismaAccounts,
    RuntimeSqlDatabase,
    AccessGuard,
    InternalServiceGuard,
    {
      provide: AccessTokens,
      useFactory: () =>
        new AccessTokens({
          secret: required("JWT_SECRET"),
          issuer: "buntu-commons",
          audience: "buntu-commons",
          lifetimeSeconds: 900,
        }),
    },
    {
      provide: AUTHORIZATION,
      inject: [AccessTokens, PrismaAccounts],
      useFactory: (tokens: AccessTokens, accounts: PrismaAccounts) =>
        new Authorization(tokens, accounts),
    },
    {
      provide: LOGIN,
      inject: [PrismaAccounts, AccessTokens],
      useFactory: (accounts: PrismaAccounts, tokens: AccessTokens) =>
        Login.create(accounts, tokens),
    },
    {
      provide: REGISTRATION,
      inject: [PrismaAccounts],
      useFactory: (accounts: PrismaAccounts) => new Registration(accounts),
    },
    {
      provide: LOGIN_RATE_LIMIT,
      inject: [RuntimeSqlDatabase],
      useFactory: (db: RuntimeSqlDatabase) =>
        new LoginRateLimit(
          new SqlLoginRateLimitStore(db),
          required("JWT_SECRET"),
        ),
    },
    {
      provide: CONNECTION_TICKETS,
      inject: [PrismaAccounts],
      useFactory: (accounts: PrismaAccounts) => new ConnectionTickets(accounts),
    },
    {
      provide: INTERNAL_TICKET_SECRET,
      useFactory: () => required("INTERNAL_SERVICE_SECRET"),
    },
  ],
  exports: [AccessGuard, AUTHORIZATION, PrismaAccounts],
})
export class SecurityModule {}
