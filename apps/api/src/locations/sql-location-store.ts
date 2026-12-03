import { randomUUID } from 'node:crypto';
import type { LocationDto } from '../../../../packages/contracts/dist/index.js';
import { catalogAudit, lockActiveAdmin, queueResourceEvent, type CatalogActor } from '../catalog/sql-catalog-common.js';
import type { SqlExecutor, SqlTransactions } from '../database/sql-executor.js';
import type { LocationStore } from './locations.controller.js';

/** Provisional store for the draft schema; not wired to the main app. */
export class SqlLocationStore implements LocationStore {
  constructor(private readonly db: SqlExecutor, private readonly transactions: SqlTransactions) {}

  async list(query: { page: number; pageSize: number; search?: string }) {
    const result = await this.db.query<{ items: LocationDto[]; total: number }>(
      `WITH matches AS MATERIALIZED (
         SELECT id, name, timezone, active FROM catalog_locations
         WHERE $1 = '' OR position(lower($1) IN lower(name)) > 0
       ), page AS (SELECT * FROM matches ORDER BY lower(name), id LIMIT $2 OFFSET $3)
       SELECT (SELECT count(*)::integer FROM matches) AS total,
         COALESCE(jsonb_agg(to_jsonb(page) ORDER BY lower(page.name), page.id), '[]'::jsonb) AS items FROM page`,
      [query.search ?? '', query.pageSize, (query.page - 1) * query.pageSize],
    );
    return result.rows[0];
  }

  async find(id: string): Promise<LocationDto | null> {
    const result = await this.db.query<LocationDto>('SELECT id, name, timezone, active FROM catalog_locations WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }

  create(actor: CatalogActor, input: { name: string; timezone: string }) {
    return this.transactions.withTransaction(async tx => {
      if (!await lockActiveAdmin(tx, actor)) return { kind: 'forbidden' as const };
      const result = await tx.query<LocationDto>(
        'INSERT INTO catalog_locations (id, name, timezone) VALUES ($1, $2, $3) RETURNING id, name, timezone, active',
        [randomUUID(), input.name, input.timezone],
      );
      const location = result.rows[0];
      await catalogAudit(tx, actor.id, location.id, 'location.created');
      return { kind: 'ok' as const, location };
    });
  }

  update(actor: CatalogActor, id: string, input: { name?: string; timezone?: string; active?: boolean }) {
    return this.transactions.withTransaction(async tx => {
      if (!await lockActiveAdmin(tx, actor)) return { kind: 'forbidden' as const };
      const found = await tx.query<LocationDto>('SELECT id, name, timezone, active FROM catalog_locations WHERE id = $1 FOR UPDATE', [id]);
      const old = found.rows[0];
      if (!old) return { kind: 'not-found' as const };
      const name = input.name ?? old.name;
      const timezone = input.timezone ?? old.timezone;
      const active = input.active ?? old.active;
      if (name === old.name && timezone === old.timezone && active === old.active) return { kind: 'ok' as const, location: old };
      const updated = await tx.query<LocationDto>(
        'UPDATE catalog_locations SET name = $2, timezone = $3, active = $4, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, name, timezone, active',
        [id, name, timezone, active],
      );
      // Resource and location writers must share this location-before-resource lock order.
      const resources = await tx.query<{ id: string }>(
        'SELECT id FROM catalog_resources WHERE location_id = $1 ORDER BY id FOR UPDATE', [id],
      );
      for (const resource of resources.rows) {
        const version = await tx.query<{ version: number }>('UPDATE catalog_resources SET version = version + 1 WHERE id = $1 RETURNING version', [resource.id]);
        await queueResourceEvent(tx, resource.id, id, version.rows[0].version);
      }
      await catalogAudit(tx, actor.id, id, 'location.updated');
      return { kind: 'ok' as const, location: updated.rows[0] };
    });
  }
}
