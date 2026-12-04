const test = require('node:test');
const assert = require('node:assert/strict');

test('password hashes use random salts and verify only the exact password', async () => {
  const { hashPassword, verifyPassword } = await import('../dist/auth/password.js');
  const password = ' a long password with spaces 🔒 ';
  const first = await hashPassword(password);
  const second = await hashPassword(password);

  assert.match(first, /^scrypt\$v1\$16384\$8\$5\$/);
  assert.notEqual(first, second);
  assert.equal(first.includes(password), false);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword(password.trim(), first), false);
  assert.equal(await verifyPassword('incorrect', first), false);
});

test('verification rejects malformed, altered and unsupported records', async () => {
  const { hashPassword, verifyPassword } = await import('../dist/auth/password.js');
  const valid = await hashPassword('correct password');
  const parts = valid.split('$');
  const corruptKey = [...parts];
  corruptKey[6] = corruptKey[6].slice(0, -1) + '!';
  const nonCanonicalSalt = [...parts];
  // The final character of 16 bytes encoded as base64url has four zero bits.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const last = nonCanonicalSalt[5].at(-1);
  nonCanonicalSalt[5] = nonCanonicalSalt[5].slice(0, -1) + alphabet[alphabet.indexOf(last) + 1];
  for (const invalid of [
    '', 'x'.repeat(129), valid.replace('$v1$', '$v2$'),
    valid.replace('$16384$', '$99999999$'), corruptKey.join('$'), nonCanonicalSalt.join('$'),
    valid + '$extra', null,
  ]) {
    assert.equal(await verifyPassword('correct password', invalid), false);
  }
});

test('input bounds apply to UTF-8 bytes and never silently truncate', async () => {
  const { hashPassword, verifyPassword } = await import('../dist/auth/password.js');
  const valid = await hashPassword('😀'.repeat(256));
  assert.equal(await verifyPassword('😀'.repeat(256), valid), true);
  assert.equal(await verifyPassword('😀'.repeat(257), valid), false);
  assert.equal(await verifyPassword('', valid), false);
  await assert.rejects(hashPassword(''), RangeError);
  await assert.rejects(hashPassword('😀'.repeat(257)), RangeError);
});
