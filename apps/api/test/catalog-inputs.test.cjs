const test = require('node:test');
const assert = require('node:assert/strict');

test('location inputs require valid names and named time zones, and reject extra fields', async () => {
  const { createLocationInput, updateLocationInput } = await import('../dist/catalog/catalog-inputs.js');
  assert.deepEqual(createLocationInput.parse({ name: '  Nairobi Hub  ', timezone: 'Africa/Nairobi' }), { name: 'Nairobi Hub', timezone: 'Africa/Nairobi' });
  for (const input of [
    { name: ' ', timezone: 'Africa/Nairobi' }, { name: 'Hub', timezone: 'Africa/Imaginary' },
    { name: 'Hub', timezone: '+03:00' }, { name: 'Hub', timezone: 'Africa/Nairobi', active: true },
  ]) assert.equal(createLocationInput.safeParse(input).success, false);
  assert.equal(updateLocationInput.safeParse({}).success, false);
  assert.equal(updateLocationInput.safeParse({ active: false }).success, true);
});

test('resource inputs validate capacity, types, amenities and status', async () => {
  const { createResourceInput, updateResourceInput } = await import('../dist/catalog/catalog-inputs.js');
  const resource = { locationId: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', name: 'Desk 1', type: 'DESK' };
  assert.deepEqual(createResourceInput.parse(resource), { ...resource, capacity: 1, amenities: [] });
  for (const value of [
    { ...resource, capacity: 0 }, { ...resource, capacity: 1.5 }, { ...resource, type: 'UNKNOWN' },
    { ...resource, status: 'ACTIVE' }, { ...resource, amenities: ['Wi-Fi', ' wi-fi '] },
    { ...resource, locationId: 'bad-id' },
  ]) assert.equal(createResourceInput.safeParse(value).success, false);
  assert.equal(updateResourceInput.safeParse({}).success, false);
  assert.equal(updateResourceInput.safeParse({ status: 'ARCHIVED' }).success, true);
  assert.equal(updateResourceInput.safeParse({ capacity: '4' }).success, false);
});

test('query inputs bound pagination and validate paired, ordered offset timestamps', async () => {
  const { catalogQueryInput, availabilityQueryInput } = await import('../dist/catalog/catalog-inputs.js');
  assert.deepEqual(catalogQueryInput.parse({}), { page: 1, pageSize: 20 });
  assert.deepEqual(catalogQueryInput.parse({ page: '2', pageSize: '50', search: ' desk ' }), { page: 2, pageSize: 50, search: 'desk' });
  for (const input of [{ page: '0' }, { page: '01' }, { page: '-1' }, { pageSize: '101' }, { page: '1e2' }, { unused: 'x' }]) {
    assert.equal(catalogQueryInput.safeParse(input).success, false);
  }
  const valid = { startsAt: '2026-12-03T09:00:00+03:00', endsAt: '2026-12-03T10:00:00+03:00' };
  assert.equal(availabilityQueryInput.safeParse(valid).success, true);
  assert.equal(availabilityQueryInput.safeParse({}).success, true);
  assert.equal(availabilityQueryInput.safeParse({ locationId: 'c4c96eb8-2a82-4c28-86e3-84bab8395413', type: 'DESK', amenity: 'Wi-Fi' }).success, true);
  for (const input of [
    { startsAt: valid.startsAt }, { endsAt: valid.endsAt }, { ...valid, startsAt: '2026-12-03T09:00:00' },
    { ...valid, endsAt: valid.startsAt }, { ...valid, endsAt: '2026-12-03T05:00:00Z' },
    { ...valid, startsAt: '2026-02-30T00:00:00Z' }, { type: 'UNKNOWN' }, { locationId: 'invalid' },
  ]) assert.equal(availabilityQueryInput.safeParse(input).success, false);
});
