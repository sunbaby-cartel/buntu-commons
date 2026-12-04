/** Minimal parameterized-query boundary; do not interpolate untrusted SQL values. */
export interface SqlExecutor {
  query<Row extends object>(sql: string, values: unknown[]): Promise<{ rows: Row[] }>;
}

/** The callback must run on one connection and roll back if it throws. */
export interface SqlTransactions {
  withTransaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T>;
}
