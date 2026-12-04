import { randomUUID } from 'node:crypto';
import type { SqlExecutor, SqlTransactions } from '../database/sql-executor.js';
import type { AdminBootstrapStore } from './admin-bootstrap.js';
import type { AdministrationStore, AdministrationTransaction, ManagedAccount } from './account-administration.js';

/** Transaction-scoped lock shared by bootstrap and all administrator changes. */
async function lockAdminChanges(tx: SqlExecutor): Promise<void> {
  const settings = await tx.query<{ transaction_isolation: string }>('SHOW transaction_isolation', []);
  if (settings.rows[0]?.transaction_isolation !== 'read committed') {
    throw new Error('Admin transactions require READ COMMITTED isolation');
  }
  await tx.query('SELECT pg_advisory_xact_lock($1, $2)', [1112886868, 1]);
}

/** Provisional adapter for the draft account and audit schema; never connect without schema review. */
export class SqlAdminStore implements AdministrationStore, AdminBootstrapStore {
  constructor(private readonly transactions: SqlTransactions) {}

  withAdminMutationLock<T>(work: (transaction: AdministrationTransaction) => Promise<T>): Promise<T> {
    return this.transactions.withTransaction(async tx => {
      await lockAdminChanges(tx);
      return work({
        findAccount: async id => {
          const result = await tx.query<ManagedAccount>(
            'SELECT id, role, active, auth_version AS "authVersion" FROM accounts WHERE id = $1 FOR UPDATE', [id],
          );
          return result.rows[0] ?? null;
        },
        countActiveAdministrators: async () => {
          const result = await tx.query<{ count: number }>(
            "SELECT count(*)::integer AS count FROM accounts WHERE role = 'ADMIN' AND active = TRUE", [],
          );
          return result.rows[0].count;
        },
        updateAccount: async (id, update) => {
          const result = await tx.query<ManagedAccount>(
            `UPDATE accounts SET role = $2, active = $3, auth_version = $4, updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 RETURNING id, role, active, auth_version AS "authVersion"`,
            [id, update.role, update.active, update.authVersion],
          );
          if (!result.rows[0]) throw new Error('Account disappeared during update');
          return result.rows[0];
        },
        recordAudit: async input => {
          await tx.query(
            `INSERT INTO account_audit_entries (id, actor_id, target_id, action, role_changed, active_changed)
             VALUES ($1, $2, $3, 'account.updated', $4, $5)`,
            [randomUUID(), input.actorId, input.targetId, input.roleChanged, input.activeChanged],
          );
        },
      });
    });
  }

  createFirstAdministrator(input: { displayName: string; email: string; passwordHash: string }): Promise<'created' | 'already-initialized' | 'duplicate-email'> {
    return this.transactions.withTransaction(async tx => {
      await lockAdminChanges(tx);
      const existing = await tx.query<{ found: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM accounts WHERE role = 'ADMIN') AS found", [],
      );
      if (existing.rows[0].found) return 'already-initialized';
      const id = randomUUID();
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO accounts (id, display_name, email, password_hash, role, active, auth_version)
         VALUES ($1, $2, $3, $4, 'ADMIN', TRUE, 0) ON CONFLICT (email) DO NOTHING RETURNING id`,
        [id, input.displayName, input.email, input.passwordHash],
      );
      if (!inserted.rows.length) return 'duplicate-email';
      await tx.query(
        `INSERT INTO account_audit_entries (id, actor_id, target_id, action, role_changed, active_changed)
         VALUES ($1, NULL, $2, 'admin.bootstrap', TRUE, TRUE)`, [randomUUID(), id],
      );
      return 'created';
    });
  }
}
