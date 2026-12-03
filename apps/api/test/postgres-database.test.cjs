const test = require('node:test');
const assert = require('node:assert/strict');

function fakePool(failOn) {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (failOn?.includes(sql)) throw new Error(`failed ${sql}`);
      return { rows: sql === 'SELECT $1 AS value' ? [{ value: values[0] }] : [] };
    },
    release(destroy) { calls.push({ release: destroy }); },
  };
  return { calls, connect: async () => client, query: client.query.bind(client) };
}

test('transaction uses one pooled client, passes parameters and commits', async () => {
  const { PostgresDatabase } = await import('../dist/database/postgres-database.js');
  const pool = fakePool();
  const database = new PostgresDatabase(pool);
  const result = await database.withTransaction(tx => tx.query('SELECT $1 AS value', ['safe value']));
  assert.deepEqual(result.rows, [{ value: 'safe value' }]);
  assert.deepEqual(pool.calls, [
    { sql: 'BEGIN ISOLATION LEVEL READ COMMITTED', values: undefined },
    { sql: 'SELECT $1 AS value', values: ['safe value'] },
    { sql: 'COMMIT', values: undefined }, { release: false },
  ]);
});

test('work failures roll back and broken transaction connections are discarded', async () => {
  const { PostgresDatabase } = await import('../dist/database/postgres-database.js');
  for (const failures of [['SELECT $1 AS value'], ['SELECT $1 AS value', 'ROLLBACK'], ['COMMIT'], ['BEGIN ISOLATION LEVEL READ COMMITTED']]) {
    const pool = fakePool(failures);
    const database = new PostgresDatabase(pool);
    await assert.rejects(database.withTransaction(tx => tx.query('SELECT $1 AS value', ['value'])));
    const last = pool.calls.at(-1);
    assert.equal(last.release, failures.includes('ROLLBACK') || failures.includes('COMMIT') || failures.includes('BEGIN ISOLATION LEVEL READ COMMITTED'));
    if (!failures.includes('BEGIN ISOLATION LEVEL READ COMMITTED')) {
      assert.equal(pool.calls.some(call => call.sql === 'ROLLBACK'), true);
    }
  }
});
