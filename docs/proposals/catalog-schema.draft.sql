-- DRAFT FOR REVIEW ONLY. Use only with a disposable test database.
-- The booking and realtime owners must approve the final shared schema.
CREATE TABLE catalog_locations (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  timezone TEXT NOT NULL CHECK (char_length(timezone) BETWEEN 1 AND 100),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE catalog_resources (
  id UUID PRIMARY KEY,
  location_id UUID NOT NULL REFERENCES catalog_locations(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  type TEXT NOT NULL CHECK (type IN ('DESK', 'MEETING_ROOM', 'TRAINING_SEAT')),
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 1000),
  amenities TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'OUT_OF_SERVICE', 'ARCHIVED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (cardinality(amenities) <= 20)
);
CREATE UNIQUE INDEX catalog_resources_location_name_unique ON catalog_resources(location_id, lower(name));

CREATE TABLE catalog_audit_entries (
  id UUID PRIMARY KEY,
  actor_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE catalog_outbox_events (
  event_id UUID PRIMARY KEY,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivered_at TIMESTAMPTZ
);
