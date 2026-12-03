import { randomUUID } from 'node:crypto';
import type { SqlExecutor } from '../database/sql-executor.js';

export type CatalogActor = { id: string; authVersion: number };

/** Rechecks and locks the authenticated actor for the duration of a write. */
export async function lockActiveAdmin(tx: SqlExecutor, actor: CatalogActor): Promise<boolean> {
  const result = await tx.query<{ role: string; active: boolean; authVersion: number }>(
    'SELECT role, active, auth_version AS "authVersion" FROM accounts WHERE id = $1 FOR SHARE', [actor.id],
  );
  const account = result.rows[0];
  return !!account && account.role === 'ADMIN' && account.active && account.authVersion === actor.authVersion;
}

export async function catalogAudit(tx: SqlExecutor, actorId: string, entityId: string, action: string): Promise<void> {
  await tx.query('INSERT INTO catalog_audit_entries (id, actor_id, entity_id, action) VALUES ($1, $2, $3, $4)',
    [randomUUID(), actorId, entityId, action]);
}

export async function queueResourceEvent(tx: SqlExecutor, resourceId: string, locationId: string, resourceVersion: number): Promise<void> {
  const eventId = randomUUID();
  const payload = { eventId, schemaVersion: 1, resourceId, locationId, occurredAt: new Date().toISOString(), resourceVersion };
  await tx.query('INSERT INTO catalog_outbox_events (event_id, payload) VALUES ($1, $2::jsonb)', [eventId, JSON.stringify(payload)]);
}
