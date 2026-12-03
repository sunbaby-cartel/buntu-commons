-- DRAFT FOR REVIEW ONLY. Use only with a disposable test database.
CREATE TABLE connection_tickets (
  ticket_hash TEXT PRIMARY KEY CHECK (ticket_hash ~ '^[a-f0-9]{64}$'),
  user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  auth_version INTEGER NOT NULL CHECK (auth_version >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);
CREATE INDEX connection_tickets_user_id_idx ON connection_tickets(user_id);
CREATE INDEX connection_tickets_expires_at_idx ON connection_tickets(expires_at);
