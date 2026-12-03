/** Minimal parameterized-query boundary; do not interpolate untrusted SQL values. */
export interface SqlExecutor {
  query<Row extends object>(sql: string, values: unknown[]): Promise<{ rows: Row[] }>;
}
