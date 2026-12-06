-- DRAFT READ MODEL FOR DISPOSABLE TESTS ONLY. This is not a booking migration.
-- Member 3 must agree on the authoritative booking schema and write constraints.
CREATE TABLE availability_booking_intervals (
  id UUID PRIMARY KEY,
  resource_id UUID NOT NULL REFERENCES catalog_resources(id) ON DELETE RESTRICT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED')),
  CHECK (ends_at > starts_at)
);
CREATE INDEX availability_booking_active_resource_time_idx
  ON availability_booking_intervals(resource_id, starts_at, ends_at)
  WHERE status IN ('CONFIRMED', 'CHECKED_IN');
