import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AccountReader } from "../auth/authorization.js";
import type { LoginAccountReader } from "../auth/login.js";
import type { MemberAccountWriter } from "../auth/registration.js";
import type {
  AdministrationStore,
  AdministrationTransaction,
} from "../users/account-administration.js";
import type { AccountDirectory } from "../users/users.controller.js";
import type { AdminBootstrapStore } from "../users/admin-bootstrap.js";
import type { ConnectionTicketStore } from "../auth/connection-tickets.js";
import { TicketIdentityInvalidError } from "../auth/connection-tickets.js";

export type RuntimeActor = { id: string; authVersion: number };
export type RuntimeTx = Prisma.TransactionClient;
const managed = {
  id: true,
  role: true,
  active: true,
  authVersion: true,
} as const;
export async function currentActor(
  tx: RuntimeTx,
  actor: RuntimeActor,
  admin = false,
) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${actor.id}::uuid FOR SHARE`;
  const user = await tx.user.findUnique({
    where: { id: actor.id },
    select: managed,
  });
  return user?.active &&
    user.authVersion === actor.authVersion &&
    (!admin || user.role === "ADMIN")
    ? user
    : null;
}
export async function runtimeAudit(
  tx: RuntimeTx,
  actorId: string,
  targetId: string,
  action: string,
  metadata: Prisma.InputJsonValue = {},
) {
  await tx.runtimeAudit.create({
    data: { actorId, targetId, action, metadata },
  });
}

/** Production adapter for the existing Buntu tables; keeps the team's security domain intact. */
@Injectable()
export class PrismaAccounts
  implements
    AccountReader,
    LoginAccountReader,
    MemberAccountWriter,
    AdministrationStore,
    AccountDirectory,
    AdminBootstrapStore,
    ConnectionTicketStore
{
  constructor(private readonly db: PrismaService) {}
  findById(id: string) {
    return this.db.user.findUnique({ where: { id }, select: managed });
  }
  findByEmail(email: string) {
    return this.db.user.findUnique({
      where: { email },
      select: { ...managed, name: true, email: true, passwordHash: true },
    });
  }
  async createMember(input: {
    displayName: string;
    email: string;
    passwordHash: string;
  }): Promise<"created" | "duplicate"> {
    try {
      await this.db.user.create({
        data: {
          name: input.displayName,
          email: input.email,
          passwordHash: input.passwordHash,
          role: "MEMBER",
        },
      });
      return "created";
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return "duplicate";
      throw e;
    }
  }
  withAdminMutationLock<T>(
    work: (transaction: AdministrationTransaction) => Promise<T>,
  ): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(724031)`;
      return work({
        findAccount: async (id) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id=${id}::uuid FOR UPDATE`;
          return tx.user.findUnique({ where: { id }, select: managed });
        },
        countActiveAdministrators: () =>
          tx.user.count({ where: { role: "ADMIN", active: true } }),
        updateAccount: (id, data) =>
          tx.user.update({ where: { id }, data, select: managed }),
        recordAudit: (input) =>
          runtimeAudit(tx, input.actorId, input.targetId, "account.updated", {
            roleChanged: input.roleChanged,
            activeChanged: input.activeChanged,
          }),
      });
    });
  }
  async list(
    actor: RuntimeActor,
    query: { page: number; pageSize: number; search?: string },
  ) {
    return this.db.$transaction(async (tx) => {
      if (!(await currentActor(tx, actor, true)))
        return { kind: "forbidden" as const };
      const where = query.search
        ? {
            OR: [
              {
                name: { contains: query.search, mode: "insensitive" as const },
              },
              {
                email: { contains: query.search, mode: "insensitive" as const },
              },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        tx.user.findMany({
          where,
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        }),
        tx.user.count({ where }),
      ]);
      return {
        kind: "ok" as const,
        items: rows.map((u) => ({
          id: u.id,
          displayName: u.name,
          email: u.email,
          role: u.role,
          active: u.active,
        })),
        total,
      };
    });
  }
  createFirstAdministrator(input: {
    displayName: string;
    email: string;
    passwordHash: string;
  }): Promise<"created" | "already-initialized" | "duplicate-email"> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(724031)`;
      if (await tx.user.count({ where: { role: "ADMIN" } }))
        return "already-initialized";
      if (await tx.user.findUnique({ where: { email: input.email } }))
        return "duplicate-email";
      await tx.user.create({
        data: {
          name: input.displayName,
          email: input.email,
          passwordHash: input.passwordHash,
          role: "ADMIN",
        },
      });
      return "created";
    });
  }
  async create(input: {
    hash: string;
    userId: string;
    authVersion: number;
    expiresAt: Date;
  }) {
    await this.db.$transaction(async (tx) => {
      if (
        !(await currentActor(tx, {
          id: input.userId,
          authVersion: input.authVersion,
        }))
      )
        throw new TicketIdentityInvalidError();
      await tx.wsTicket.create({ data: input });
    });
  }
  consumeActive(hash: string, now: Date) {
    return this.db.$transaction(async (tx) => {
      const ticket = await tx.wsTicket.findUnique({ where: { hash } });
      if (
        !ticket ||
        !(await currentActor(tx, {
          id: ticket.userId,
          authVersion: ticket.authVersion,
        }))
      )
        return null;
      const changed = await tx.wsTicket.updateMany({
        where: { hash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      return changed.count === 1 ? { userId: ticket.userId } : null;
    });
  }
}
