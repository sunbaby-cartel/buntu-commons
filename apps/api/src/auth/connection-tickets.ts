import { createHash, randomBytes } from 'node:crypto';

const LIFETIME_MS = 30_000;
const TICKET = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The account changed between token validation and ticket issuance. */
export class TicketIdentityInvalidError extends Error {}

/** The database implementation must enforce atomicity and the account checks. */
export interface ConnectionTicketStore {
  create(input: { hash: string; userId: string; authVersion: number; expiresAt: Date }): Promise<void>;
  /** Atomically consume only if unused, unexpired, active and at the stored auth version. */
  consumeActive(hash: string, now: Date): Promise<{ userId: string } | null>;
}

function digest(ticket: string): string {
  return createHash('sha256').update(ticket, 'utf8').digest('hex');
}

/** Ticket issuance must only be called after the request has been authorized. */
export class ConnectionTickets {
  constructor(private readonly store: ConnectionTicketStore, private readonly clock: () => Date = () => new Date()) {}

  async issue(identity: { userId: string; authVersion: number }): Promise<{ ticket: string; expiresAt: Date }> {
    if (!identity || !UUID.test(identity.userId) || !Number.isSafeInteger(identity.authVersion) || identity.authVersion < 0) {
      throw new Error('Invalid account identity');
    }
    const ticket = randomBytes(32).toString('base64url');
    const expiresAt = new Date(this.clock().getTime() + LIFETIME_MS);
    await this.store.create({ hash: digest(ticket), userId: identity.userId, authVersion: identity.authVersion, expiresAt });
    return { ticket, expiresAt };
  }

  async consume(ticket: string): Promise<{ userId: string } | null> {
    if (typeof ticket !== 'string' || !TICKET.test(ticket)) return null;
    const bytes = Buffer.from(ticket, 'base64url');
    if (bytes.length !== 32 || bytes.toString('base64url') !== ticket) return null;
    return this.store.consumeActive(digest(ticket), this.clock());
  }
}
