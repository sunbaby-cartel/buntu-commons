import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { canonicalEmail } from './registration.js';

export type LimitBucket = { key: string; maxAttempts: number; windowSeconds: number };
export interface LoginRateLimitStore {
  /** Atomically consumes all buckets and returns a retry delay, or zero when allowed. */
  consume(buckets: LimitBucket[]): Promise<number>;
}

function canonicalIp(input: string): string | null {
  const family = isIP(input);
  if (family === 4) return input;
  if (family !== 6) return null;
  const normalized = new URL(`http://[${input}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(normalized);
  if (!mapped) return normalized;
  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

/** Depends on a trusted client address, not an untrusted forwarded header. */
export class LoginRateLimit {
  private readonly key: Buffer;
  constructor(private readonly store: LoginRateLimitStore, secret: string) {
    if (typeof secret !== 'string' || !/^[A-Za-z0-9_-]{43,86}$/.test(secret)) throw new Error('Invalid rate-limit secret');
    const bytes = Buffer.from(secret, 'base64url');
    if (bytes.length < 32 || bytes.length > 64 || bytes.toString('base64url') !== secret) throw new Error('Invalid rate-limit secret');
    this.key = bytes;
  }

  async consume(email: unknown, clientIp: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const ip = canonicalIp(clientIp);
    if (!ip) throw new Error('A trusted client IP address is required');
    const digest = (scope: string, value: string) => createHmac('sha256', this.key).update(scope).update('\0').update(value).digest('hex');
    const buckets: LimitBucket[] = [{ key: digest('login:ip', ip), maxAttempts: 30, windowSeconds: 900 }];
    const normalizedEmail = canonicalEmail(email);
    if (normalizedEmail) buckets.push({ key: digest('login:account', normalizedEmail), maxAttempts: 5, windowSeconds: 900 });
    const retryAfterSeconds = await this.store.consume(buckets);
    return { allowed: retryAfterSeconds === 0, retryAfterSeconds };
  }
}
