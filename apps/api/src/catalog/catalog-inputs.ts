import { z } from 'zod';

// Proposed API inputs: coordinate these field names and limits with the team.
const name = z.string().trim().min(1).max(120);
const uuid = z.uuid();
const timezone = z.string().max(100).refine(value => {
  if (!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)+)$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
});
const amenities = z.array(z.string().trim().min(1).max(100)).max(20)
  .refine(values => new Set(values.map(value => value.toLowerCase())).size === values.length);
const capacity = z.number().int().min(1).max(1000);

export const createLocationInput = z.strictObject({ name, timezone });
export const updateLocationInput = z.strictObject({
  name: name.optional(), timezone: timezone.optional(), active: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0 && Object.values(value).some(item => item !== undefined));

export const createResourceInput = z.strictObject({
  locationId: uuid,
  name,
  type: z.enum(['DESK', 'MEETING_ROOM', 'TRAINING_SEAT']),
  capacity: capacity.default(1),
  amenities: amenities.default([]),
});
export const updateResourceInput = z.strictObject({
  name: name.optional(), capacity: capacity.optional(), amenities: amenities.optional(),
  status: z.enum(['ACTIVE', 'OUT_OF_SERVICE', 'ARCHIVED']).optional(),
}).refine(value => Object.keys(value).length > 0 && Object.values(value).some(item => item !== undefined));

function integerQuery(fallback: number, max: number) {
  return z.string().regex(/^[1-9][0-9]*$/).transform(Number)
    .pipe(z.number().int().min(1).max(max)).default(fallback);
}

export const catalogQueryInput = z.strictObject({
  page: integerQuery(1, 10_000),
  pageSize: integerQuery(20, 100),
  search: z.string().trim().max(100).optional(),
});

const timestamp = z.iso.datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)));
export const availabilityQueryInput = z.strictObject({
  page: integerQuery(1, 10_000),
  pageSize: integerQuery(20, 100),
  search: z.string().trim().max(100).optional(),
  locationId: uuid.optional(),
  type: z.enum(['DESK', 'MEETING_ROOM', 'TRAINING_SEAT']).optional(),
  amenity: z.string().trim().min(1).max(100).optional(),
  startsAt: timestamp.optional(),
  endsAt: timestamp.optional(),
}).refine(value => {
  if (value.startsAt === undefined && value.endsAt === undefined) return true;
  return value.startsAt !== undefined && value.endsAt !== undefined && Date.parse(value.endsAt) > Date.parse(value.startsAt);
}, {
  message: 'Provide both timestamps and ensure end is after start',
});
