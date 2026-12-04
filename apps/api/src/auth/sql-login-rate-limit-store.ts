import type { SqlTransactions } from '../database/sql-executor.js';
import type { LimitBucket, LoginRateLimitStore } from './login-rate-limit.js';

/** Uses database time and atomic upserts; persistent schema and cleanup are not yet deployed. */
export class SqlLoginRateLimitStore implements LoginRateLimitStore {
  constructor(private readonly transactions: SqlTransactions) {}

  consume(buckets: LimitBucket[]): Promise<number> {
    if (buckets.length < 1 || buckets.length > 2 || new Set(buckets.map(bucket => bucket.key)).size !== buckets.length ||
        buckets.some(bucket => !/^[a-f0-9]{64}$/.test(bucket.key) || !Number.isInteger(bucket.maxAttempts) ||
          bucket.maxAttempts < 1 || bucket.maxAttempts > 10_000 || !Number.isInteger(bucket.windowSeconds) ||
          bucket.windowSeconds < 1 || bucket.windowSeconds > 86_400)) throw new Error('Invalid rate-limit bucket');
    return this.transactions.withTransaction(async tx => {
      let retry = 0;
      // All callers acquire locks in the same order to avoid cross-bucket deadlocks.
      for (const bucket of [...buckets].sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0)) {
        const result = await tx.query<{ hitCount: number; retrySeconds: number }>(
          `WITH instant AS MATERIALIZED (SELECT clock_timestamp() AS value)
           INSERT INTO auth_rate_limits (bucket_key, hit_count, expires_at)
           SELECT $1, 1, value + ($2 * INTERVAL '1 second') FROM instant
           ON CONFLICT (bucket_key) DO UPDATE SET
             hit_count = CASE WHEN auth_rate_limits.expires_at <= (SELECT value FROM instant) THEN 1
               WHEN auth_rate_limits.hit_count >= $3 THEN $3 ELSE auth_rate_limits.hit_count + 1 END,
             expires_at = CASE WHEN auth_rate_limits.expires_at <= (SELECT value FROM instant)
               THEN (SELECT value FROM instant) + ($2 * INTERVAL '1 second') ELSE auth_rate_limits.expires_at END
           RETURNING hit_count AS "hitCount",
             GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - clock_timestamp()))))::integer AS "retrySeconds"`,
          [bucket.key, bucket.windowSeconds, bucket.maxAttempts + 1],
        );
        if (result.rows[0].hitCount > bucket.maxAttempts) retry = Math.max(retry, result.rows[0].retrySeconds, 1);
      }
      return retry;
    });
  }
}
