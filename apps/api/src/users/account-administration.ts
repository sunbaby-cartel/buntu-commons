import { z } from 'zod';
import type { AccountRole } from '../auth/authorization.js';

const uuid = z.uuid();
const change = z.strictObject({
  role: z.enum(['MEMBER', 'STAFF', 'ADMIN']).optional(),
  active: z.boolean().optional(),
}).refine(value => value.role !== undefined || value.active !== undefined);

export type ManagedAccount = { id: string; role: AccountRole; active: boolean; authVersion: number };

export interface AdministrationTransaction {
  findAccount(id: string): Promise<ManagedAccount | null>;
  countActiveAdministrators(): Promise<number>;
  updateAccount(id: string, update: { role: AccountRole; active: boolean; authVersion: number }): Promise<ManagedAccount>;
  recordAudit(input: { actorId: string; targetId: string; roleChanged: boolean; activeChanged: boolean }): Promise<void>;
}

/** All paths changing admin status must use the same transaction-wide lock. */
export interface AdministrationStore {
  withAdminMutationLock<T>(work: (transaction: AdministrationTransaction) => Promise<T>): Promise<T>;
}

export type AdministrationResult =
  | { kind: 'updated'; account: ManagedAccount }
  | { kind: 'unchanged'; account: ManagedAccount }
  | { kind: 'invalid' | 'forbidden' | 'not-found' | 'last-admin' };

/** The database adapter must implement locking, atomic update and audit rollback. */
export class AccountAdministration {
  constructor(private readonly store: AdministrationStore) {}

  async update(actor: { id: string; authVersion: number }, targetId: string, input: unknown): Promise<AdministrationResult> {
    const parsed = change.safeParse(input);
    if (!actor || !uuid.safeParse(actor.id).success || !Number.isSafeInteger(actor.authVersion) || actor.authVersion < 0 ||
        !uuid.safeParse(targetId).success || !parsed.success) return { kind: 'invalid' };
    return this.store.withAdminMutationLock(async tx => {
      const currentActor = await tx.findAccount(actor.id);
      if (!currentActor || currentActor.active !== true || currentActor.role !== 'ADMIN' ||
          currentActor.authVersion !== actor.authVersion) return { kind: 'forbidden' };
      const target = await tx.findAccount(targetId);
      if (!target) return { kind: 'not-found' };
      const role = parsed.data.role ?? target.role;
      const active = parsed.data.active ?? target.active;
      const roleChanged = role !== target.role;
      const activeChanged = active !== target.active;
      const safe = (account: ManagedAccount): ManagedAccount => ({
        id: account.id, role: account.role, active: account.active, authVersion: account.authVersion,
      });
      if (!roleChanged && !activeChanged) return { kind: 'unchanged', account: safe(target) };
      if (target.role === 'ADMIN' && target.active && (!active || role !== 'ADMIN') &&
          await tx.countActiveAdministrators() <= 1) return { kind: 'last-admin' };
      if (!Number.isSafeInteger(target.authVersion) || target.authVersion < 0 || target.authVersion >= 2_147_483_647) {
        throw new Error('Invalid account authentication version');
      }
      const updated = await tx.updateAccount(targetId, { role, active, authVersion: target.authVersion + 1 });
      await tx.recordAudit({ actorId: actor.id, targetId, roleChanged, activeChanged });
      return { kind: 'updated', account: safe(updated) };
    });
  }
}
