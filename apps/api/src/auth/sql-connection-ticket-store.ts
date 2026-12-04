import type { SqlTransactions } from '../database/sql-executor.js';
import { TicketIdentityInvalidError, type ConnectionTicketStore } from './connection-tickets.js';

/** Provisional adapter for the draft ticket schema. */
export class SqlConnectionTicketStore implements ConnectionTicketStore {
  constructor(private readonly transactions: SqlTransactions) {}

  async create(input: { hash: string; userId: string; authVersion: number; expiresAt: Date }): Promise<void> {
    await this.transactions.withTransaction(async tx => {
      const account = await tx.query<{ active: boolean; authVersion: number }>(
        'SELECT active, auth_version AS "authVersion" FROM accounts WHERE id = $1 FOR UPDATE', [input.userId],
      );
      if (!account.rows[0]?.active || account.rows[0].authVersion !== input.authVersion) throw new TicketIdentityInvalidError();
      await tx.query(
        'INSERT INTO connection_tickets (ticket_hash, user_id, auth_version, expires_at) VALUES ($1, $2, $3, $4)',
        [input.hash, input.userId, input.authVersion, input.expiresAt],
      );
    });
  }

  consumeActive(hash: string, now: Date): Promise<{ userId: string } | null> {
    return this.transactions.withTransaction(async tx => {
      const match = await tx.query<{ userId: string }>(
        `SELECT account.id AS "userId" FROM connection_tickets AS ticket
         JOIN accounts AS account ON account.id = ticket.user_id
         WHERE ticket.ticket_hash = $1 AND ticket.consumed_at IS NULL AND ticket.expires_at > $2
           AND account.active = TRUE AND account.auth_version = ticket.auth_version
         FOR UPDATE OF ticket, account`, [hash, now],
      );
      if (!match.rows[0]) return null;
      const consumed = await tx.query<{ ticket_hash: string }>(
        'UPDATE connection_tickets SET consumed_at = $2 WHERE ticket_hash = $1 AND consumed_at IS NULL RETURNING ticket_hash',
        [hash, now],
      );
      return consumed.rows.length === 1 ? match.rows[0] : null;
    });
  }
}
