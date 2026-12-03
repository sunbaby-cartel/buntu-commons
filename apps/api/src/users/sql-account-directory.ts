import type { AccountDto } from '../../../../packages/contracts/dist/index.js';
import type { AccountDirectory } from './users.controller.js';
import type { SqlTransactions } from '../database/sql-executor.js';

/** Provisional admin-only account directory for the draft schema. */
export class SqlAccountDirectory implements AccountDirectory {
  constructor(private readonly transactions: SqlTransactions) {}

  list(actor: { id: string; authVersion: number }, query: { page: number; pageSize: number; search?: string }) {
    return this.transactions.withTransaction(async tx => {
      const principal = await tx.query<{ role: string; active: boolean; authVersion: number }>(
        'SELECT role, active, auth_version AS "authVersion" FROM accounts WHERE id = $1 FOR SHARE', [actor.id],
      );
      const current = principal.rows[0];
      if (!current || current.role !== 'ADMIN' || !current.active || current.authVersion !== actor.authVersion) {
        return { kind: 'forbidden' as const };
      }

      // One statement returns the count and page from the same database snapshot.
      // POSITION treats '%' and '_' as ordinary characters rather than wildcards.
      const result = await tx.query<{ total: number; items: AccountDto[] }>(
        `WITH matches AS MATERIALIZED (
           SELECT id, display_name AS "displayName", email, role, active
           FROM accounts WHERE $1 = '' OR position(lower($1) IN lower(display_name)) > 0
             OR position(lower($1) IN lower(email)) > 0
         ), page AS (
           SELECT * FROM matches ORDER BY lower("displayName"), id LIMIT $2 OFFSET $3
         )
         SELECT (SELECT count(*)::integer FROM matches) AS total,
           COALESCE(jsonb_agg(to_jsonb(page) ORDER BY lower(page."displayName"), page.id), '[]'::jsonb) AS items FROM page`,
        [query.search ?? '', query.pageSize, (query.page - 1) * query.pageSize],
      );
      return { kind: 'ok' as const, items: result.rows[0].items, total: result.rows[0].total };
    });
  }
}
