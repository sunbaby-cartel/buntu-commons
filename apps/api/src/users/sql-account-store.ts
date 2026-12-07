import { randomUUID } from 'node:crypto';
import type { AccountReader, CurrentAccount } from '../auth/authorization.js';
import type { LoginAccount, LoginAccountReader } from '../auth/login.js';
import type { MemberAccountWriter } from '../auth/registration.js';
import type { SqlExecutor } from '../database/sql-executor.js';

/** Provisional adapter for docs/proposals/account-schema.draft.sql, not yet wired to the application. */
export class SqlAccountStore implements AccountReader, LoginAccountReader, MemberAccountWriter {
  constructor(private readonly db: SqlExecutor) {}

  async findById(id: string): Promise<CurrentAccount | null> {
    const result = await this.db.query<CurrentAccount>(
      'SELECT id, role, active, auth_version AS "authVersion" FROM accounts WHERE id = $1', [id],
    );
    return result.rows[0] ?? null;
  }

  async findByEmail(email: string): Promise<LoginAccount | null> {
    const result = await this.db.query<LoginAccount>(
      'SELECT id, display_name AS name, email, role, password_hash AS "passwordHash", active, auth_version AS "authVersion" FROM accounts WHERE email = $1', [email],
    );
    return result.rows[0] ?? null;
  }

  async createMember(input: { displayName: string; email: string; passwordHash: string }): Promise<'created' | 'duplicate'> {
    const result = await this.db.query<{ id: string }>(
      `INSERT INTO accounts (id, display_name, email, password_hash, role, active, auth_version)
       VALUES ($1, $2, $3, $4, 'MEMBER', TRUE, 0)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [randomUUID(), input.displayName, input.email, input.passwordHash],
    );
    return result.rows.length === 1 ? 'created' : 'duplicate';
  }
}
