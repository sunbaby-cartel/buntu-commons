import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// This is one of OWASP's recommended scrypt configurations.
const OPTIONS = { N: 16_384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const MAX_PASSWORD_BYTES = 1024;
const FORMAT = /^scrypt\$v1\$16384\$8\$5\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;

function validPasswordInput(password: unknown): password is string {
  return typeof password === 'string' &&
    Buffer.byteLength(password, 'utf8') > 0 &&
    Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES;
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_BYTES, OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/** Hashes a password; account password policy belongs in the caller. */
export async function hashPassword(password: string): Promise<string> {
  if (!validPasswordInput(password)) {
    throw new RangeError('Password must contain between 1 and 1024 UTF-8 bytes');
  }

  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt);
  return `scrypt$v1$16384$8$5$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

/** Rejects unrecognised or corrupt records before running an expensive KDF. */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  if (!validPasswordInput(password) || typeof encoded !== 'string' || encoded.length > 128) {
    return false;
  }

  const match = FORMAT.exec(encoded);
  if (!match) return false;
  const salt = Buffer.from(match[1], 'base64url');
  const expected = Buffer.from(match[2], 'base64url');
  if (salt.length !== SALT_BYTES || expected.length !== KEY_BYTES ||
      salt.toString('base64url') !== match[1] || expected.toString('base64url') !== match[2]) {
    return false;
  }

  const actual = await deriveKey(password, salt);
  return timingSafeEqual(expected, actual);
}
