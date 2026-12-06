import { z } from 'zod';
import type { AvailabilityDto } from '../../../../packages/contracts/dist/index.js';
import type { SqlExecutor } from '../database/sql-executor.js';
import { availabilityQueryInput } from '../catalog/catalog-inputs.js';

export interface BookingAvailability {
  list(query: z.output<typeof availabilityQueryInput>): Promise<{ items: AvailabilityDto[]; total: number }>;
}

/** Draft read adapter. It is safe to use only against an authoritative, agreed booking model. */
export class SqlBookingAvailability implements BookingAvailability {
  constructor(private readonly db: SqlExecutor) {}

  async list(query: z.output<typeof availabilityQueryInput>): Promise<{ items: AvailabilityDto[]; total: number }> {
    const result = await this.db.query<{ items: AvailabilityDto[]; total: number }>(
      `WITH bounds AS MATERIALIZED (
         SELECT statement_timestamp() AS observed_at, $1::timestamptz AS starts_at, $2::timestamptz AS ends_at
       ), matches AS MATERIALIZED (
         SELECT r.id, r.location_id, r.name, r.type, r.capacity, r.amenities, r.status,
           jsonb_build_object('id', l.id, 'name', l.name, 'timezone', l.timezone, 'active', l.active) AS location
         FROM catalog_resources r JOIN catalog_locations l ON l.id = r.location_id
         WHERE l.active = TRUE AND r.status <> 'ARCHIVED'
           AND ($3::uuid IS NULL OR r.location_id = $3::uuid)
           AND ($4::text IS NULL OR r.type = $4::text)
           AND ($5::text IS NULL OR EXISTS (SELECT 1 FROM unnest(r.amenities) AS amenity WHERE lower(amenity) = lower($5::text)))
           AND ($6::text = '' OR position(lower($6::text) IN lower(r.name)) > 0)
       ), page AS (
         SELECT * FROM matches ORDER BY lower(name), id LIMIT $7 OFFSET $8
       ), enriched AS (
         SELECT page.*,
           CASE WHEN page.status <> 'ACTIVE' THEN 'OUT_OF_SERVICE'
             WHEN EXISTS (SELECT 1 FROM availability_booking_intervals b CROSS JOIN bounds
               WHERE b.resource_id = page.id AND b.status = 'CHECKED_IN'
                 AND ((bounds.starts_at IS NULL AND b.starts_at <= bounds.observed_at AND b.ends_at > bounds.observed_at)
                   OR (bounds.starts_at IS NOT NULL AND b.starts_at < bounds.ends_at AND b.ends_at > bounds.starts_at))) THEN 'CHECKED_IN'
             WHEN EXISTS (SELECT 1 FROM availability_booking_intervals b CROSS JOIN bounds
               WHERE b.resource_id = page.id AND b.status = 'CONFIRMED'
                 AND ((bounds.starts_at IS NULL AND b.starts_at <= bounds.observed_at AND b.ends_at > bounds.observed_at)
                   OR (bounds.starts_at IS NOT NULL AND b.starts_at < bounds.ends_at AND b.ends_at > bounds.starts_at))) THEN 'RESERVED'
             ELSE 'AVAILABLE' END AS availability_status,
           CASE WHEN (SELECT starts_at FROM bounds) IS NOT NULL THEN NULL ELSE (
             SELECT min(boundary) FROM (
               SELECT b.starts_at AS boundary FROM availability_booking_intervals b CROSS JOIN bounds
                 WHERE b.resource_id = page.id AND b.status IN ('CONFIRMED', 'CHECKED_IN') AND b.starts_at > bounds.observed_at
               UNION ALL
               SELECT b.ends_at AS boundary FROM availability_booking_intervals b CROSS JOIN bounds
                 WHERE b.resource_id = page.id AND b.status IN ('CONFIRMED', 'CHECKED_IN') AND b.ends_at > bounds.observed_at
             ) AS boundaries
           ) END AS next_change_at
         FROM page
       )
       SELECT (SELECT count(*)::integer FROM matches) AS total,
         COALESCE(jsonb_agg(jsonb_build_object(
           'resource', jsonb_build_object('id', id, 'locationId', location_id, 'name', name, 'type', type,
             'capacity', capacity, 'amenities', amenities, 'status', status, 'location', location),
           'status', availability_status, 'nextChangeAt', next_change_at
         ) ORDER BY lower(name), id), '[]'::jsonb) AS items FROM enriched`,
      [query.startsAt ?? null, query.endsAt ?? null, query.locationId ?? null, query.type ?? null,
        query.amenity ?? null, query.search ?? '', query.pageSize, (query.page - 1) * query.pageSize],
    );
    return result.rows[0];
  }
}
