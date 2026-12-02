import { createHash, randomBytes } from 'node:crypto';

const LIFETIME_MS = 30_000;
const TICKET = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The database implementation must enforce the atomicity and active-user checks. */
export interface ConnectionTicketStore {
  create(input: { hash: string; userId: string; expiresAt: Date }): Promise<void>;
  /** Atomically consume one unexpired, unused ticket only if the user is active. */
  consumeActive(hash: string, now: Date): Promise<{ userId: string } | null>;
}

function digest(ticket: string): string {
  return createHash('sha256').update(ticket, 'utf8').digest('hex');
}

/** Ticket issuance must only be called after the request has been authorized. */
export class ConnectionTickets {
  constructor(private readonly store: ConnectionTicketStore, private readonly clock: () => Date = () => new Date()) {}

  async issue(userId: string): Promise<{ ticket: string; expiresAt: Date }> {
    if (!UUID.test(userId)) throw new Error('Invalid account ID');
    const ticket = randomBytes(32).toString('base64url');
    const expiresAt = new Date(this.clock().getTime() + LIFETIME_MS);
    await this.store.create({ hash: digest(ticket), userId, expiresAt });
    return { ticket, expiresAt };
  }

  async consume(ticket: string): Promise<{ userId: string } | null> {
    if (typeof ticket !== 'string' || !TICKET.test(ticket)) return null;
    const bytes = Buffer.from(ticket, 'base64url');
    if (bytes.length !== 32 || bytes.toString('base64url') !== ticket) return null;
    return this.store.consumeActive(digest(ticket), this.clock());
  }
}
