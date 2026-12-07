import { randomUUID } from 'node:crypto';
import type { LocationDto, ResourceDto, ResourceStatus, ResourceType } from '../../../../packages/contracts/dist/index.js';
import { catalogAudit, lockActiveAdmin, queueResourceEvent, type CatalogActor } from '../catalog/sql-catalog-common.js';
import type { SqlExecutor, SqlTransactions } from '../database/sql-executor.js';
import { AvailabilityUnavailableError } from './availability-unavailable.js';
import type { ResourceStore } from './resources.controller.js';
import type { BookingAvailability } from './sql-booking-availability.js';
import type { z } from 'zod';
import type { availabilityQueryInput } from '../catalog/catalog-inputs.js';

type StoredResource = ResourceDto & { version: number };
const columns = 'id, location_id AS "locationId", name, type, capacity, amenities, status, version';
function safe(row: StoredResource, location: LocationDto | undefined = row.location): ResourceDto {
  return { id: row.id, locationId: row.locationId, name: row.name, type: row.type,
    capacity: row.capacity, amenities: row.amenities, status: row.status,
    ...(location ? { location: { id: location.id, name: location.name, timezone: location.timezone, active: location.active } } : {}) };
}

/** Provisional store: the optional availability adapter requires an agreed booking model. */
export class SqlResourceStore implements ResourceStore {
  constructor(private readonly db: SqlExecutor, private readonly transactions: SqlTransactions,
    private readonly bookingAvailability?: BookingAvailability) {}

  async list(query: { page: number; pageSize: number; search?: string }) {
    const result = await this.db.query<{ items: ResourceDto[]; total: number }>(
      `WITH matches AS MATERIALIZED (
         SELECT r.id, r.location_id AS "locationId", r.name, r.type, r.capacity, r.amenities, r.status,
           jsonb_build_object('id', l.id, 'name', l.name, 'timezone', l.timezone, 'active', l.active) AS location
         FROM catalog_resources r JOIN catalog_locations l ON l.id = r.location_id
         WHERE $1 = '' OR position(lower($1) IN lower(r.name)) > 0
       ), page AS (SELECT * FROM matches ORDER BY lower(name), id LIMIT $2 OFFSET $3)
       SELECT (SELECT count(*)::integer FROM matches) AS total,
         COALESCE(jsonb_agg(to_jsonb(page) ORDER BY lower(page.name), page.id), '[]'::jsonb) AS items FROM page`,
      [query.search ?? '', query.pageSize, (query.page - 1) * query.pageSize],
    );
    return result.rows[0];
  }

  async find(id: string): Promise<ResourceDto | null> {
    const result = await this.db.query<StoredResource>(
      `SELECT r.id, r.location_id AS "locationId", r.name, r.type, r.capacity, r.amenities, r.status, r.version,
         jsonb_build_object('id', l.id, 'name', l.name, 'timezone', l.timezone, 'active', l.active) AS location
       FROM catalog_resources r JOIN catalog_locations l ON l.id = r.location_id WHERE r.id = $1`, [id],
    );
    return result.rows[0] ? safe(result.rows[0]) : null;
  }

  async availability(query: z.output<typeof availabilityQueryInput>) {
    if (!this.bookingAvailability) throw new AvailabilityUnavailableError();
    return this.bookingAvailability.list(query);
  }

  create(actor: CatalogActor, input: { locationId: string; name: string; type: ResourceType; capacity: number; amenities: string[] }) {
    return this.transactions.withTransaction(async tx => {
      if (!await lockActiveAdmin(tx, actor)) return { kind: 'forbidden' as const };
      const locations = await tx.query<LocationDto>('SELECT id, name, timezone, active FROM catalog_locations WHERE id = $1 FOR UPDATE', [input.locationId]);
      if (!locations.rows[0]) return { kind: 'not-found' as const };
      if (!locations.rows[0].active) return { kind: 'conflict' as const };
      const inserted = await tx.query<StoredResource>(
        `INSERT INTO catalog_resources (id, location_id, name, type, capacity, amenities, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
         ON CONFLICT (location_id, lower(name)) DO NOTHING RETURNING ${columns}`,
        [randomUUID(), input.locationId, input.name, input.type, input.capacity, input.amenities],
      );
      if (!inserted.rows[0]) return { kind: 'conflict' as const };
      const item = inserted.rows[0];
      await catalogAudit(tx, actor.id, item.id, 'resource.created');
      await queueResourceEvent(tx, item.id, item.locationId, item.version);
      return { kind: 'ok' as const, resource: safe(item, locations.rows[0]) };
    });
  }

  async update(actor: CatalogActor, id: string, input: { name?: string; capacity?: number; amenities?: string[]; status?: ResourceStatus }) {
    try {
      return await this.transactions.withTransaction(async tx => {
        if (!await lockActiveAdmin(tx, actor)) return { kind: 'forbidden' as const };
        const reference = await tx.query<{ locationId: string }>('SELECT location_id AS "locationId" FROM catalog_resources WHERE id = $1', [id]);
        if (!reference.rows[0]) return { kind: 'not-found' as const };
        // Keep the same location-before-resource ordering as location updates.
        const locations = await tx.query<LocationDto>('SELECT id, name, timezone, active FROM catalog_locations WHERE id = $1 FOR UPDATE', [reference.rows[0].locationId]);
        const found = await tx.query<StoredResource>(`SELECT ${columns} FROM catalog_resources WHERE id = $1 FOR UPDATE`, [id]);
        const old = found.rows[0];
        if (!old) return { kind: 'not-found' as const };
        if (old.locationId !== reference.rows[0].locationId) return { kind: 'conflict' as const };
        const name = input.name ?? old.name;
        const capacity = input.capacity ?? old.capacity;
        const amenities = input.amenities ?? old.amenities;
        const status = input.status ?? old.status;
        if (name === old.name && capacity === old.capacity && status === old.status &&
            amenities.length === old.amenities.length && amenities.every((value, index) => value === old.amenities[index])) {
          return { kind: 'ok' as const, resource: safe(old, locations.rows[0]) };
        }
        const updated = await tx.query<StoredResource>(
          `UPDATE catalog_resources SET name = $2, capacity = $3, amenities = $4, status = $5,
             version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${columns}`,
          [id, name, capacity, amenities, status],
        );
        const item = updated.rows[0];
        await catalogAudit(tx, actor.id, id, 'resource.updated');
        await queueResourceEvent(tx, id, item.locationId, item.version);
        return { kind: 'ok' as const, resource: safe(item, locations.rows[0]) };
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505' &&
          'constraint' in error && error.constraint === 'catalog_resources_location_name_unique') return { kind: 'conflict' as const };
      throw error;
    }
  }
}
