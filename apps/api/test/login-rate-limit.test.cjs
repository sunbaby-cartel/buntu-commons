const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

test('SQL login limits share normalized account and IP buckets without storing personal data', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { LoginRateLimit } = await import('../dist/auth/login-rate-limit.js');
  const { SqlLoginRateLimitStore } = await import('../dist/auth/sql-login-rate-limit-store.js');
  const db = new PGlite();
  try {
    await db.exec(await readFile(path.join(__dirname, '../../../docs/proposals/auth-rate-limits.draft.sql'), 'utf8'));
    const store = new SqlLoginRateLimitStore({ withTransaction: fn => db.transaction(fn) });
    const limiter = new LoginRateLimit(store, randomBytes(32).toString('base64url'));
    for (let i = 0; i < 5; i++) assert.equal((await limiter.consume(' JUDITH@example.test ', '127.0.0.1')).allowed, true);
    const blocked = await limiter.consume('judith@example.test', '::ffff:127.0.0.1');
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 900);
    const rows = (await db.query('SELECT bucket_key, hit_count FROM auth_rate_limits')).rows;
    assert.equal(rows.length, 2);
    assert.equal(rows.some(row => row.bucket_key.includes('judith') || row.bucket_key.includes('127.0.0.1')), false);
    assert.ok(rows.every(row => /^[a-f0-9]{64}$/.test(row.bucket_key)));
    await db.query("UPDATE auth_rate_limits SET expires_at = clock_timestamp() - INTERVAL '1 second'");
    assert.equal((await limiter.consume('judith@example.test', '127.0.0.1')).allowed, true);
  } finally { await db.close(); }
});

test('login limiter rejects invalid configuration and propagates storage failures', async () => {
  const { LoginRateLimit } = await import('../dist/auth/login-rate-limit.js');
  const { SqlLoginRateLimitStore } = await import('../dist/auth/sql-login-rate-limit-store.js');
  assert.throws(() => new LoginRateLimit({ consume: async () => 0 }, 'short'));
  const limiter = new LoginRateLimit({ consume: async () => { throw new Error('database unavailable'); } }, randomBytes(32).toString('base64url'));
  await assert.rejects(limiter.consume('judith@example.test', 'not-an-ip'), /trusted client IP/);
  await assert.rejects(limiter.consume('judith@example.test', '127.0.0.1'), /database unavailable/);
  const store = new SqlLoginRateLimitStore({ withTransaction: async fn => fn({ query: async () => ({ rows: [] }) }) });
  assert.throws(() => store.consume([{ key: 'bad', maxAttempts: 5, windowSeconds: 900 }]));
});
