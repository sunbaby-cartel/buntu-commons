import type { Pool, PoolClient } from 'pg';
import type { SqlExecutor, SqlTransactions } from './sql-executor.js';

/** The pool is configured and owned by the application, including TLS and shutdown. */
export class PostgresDatabase implements SqlExecutor, SqlTransactions {
  constructor(private readonly pool: Pool) {}

  async query<Row extends object>(sql: string, values: unknown[]): Promise<{ rows: Row[] }> {
    const result = await this.pool.query(sql, values);
    return { rows: result.rows as Row[] };
  }

  async withTransaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    let phase: 'begin' | 'work' | 'commit' | 'done' = 'begin';
    let destroy = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      phase = 'work';
      const executor: SqlExecutor = {
        async query<Row extends object>(sql: string, values: unknown[]): Promise<{ rows: Row[] }> {
          const result = await client.query(sql, values);
          return { rows: result.rows as Row[] };
        },
      };
      const result = await work(executor);
      phase = 'commit';
      await client.query('COMMIT');
      phase = 'done';
      return result;
    } catch (error) {
      destroy = phase !== 'work';
      if (phase !== 'begin') {
        try { await client.query('ROLLBACK'); } catch { destroy = true; }
      }
      throw error;
    } finally {
      // Broken connections must not be returned to the pool.
      client.release(destroy);
    }
  }
}
