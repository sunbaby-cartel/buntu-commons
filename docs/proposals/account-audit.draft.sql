-- DRAFT FOR REVIEW ONLY. Use only with a disposable test database.
CREATE TABLE account_audit_entries (
  id UUID PRIMARY KEY,
  actor_id UUID REFERENCES accounts(id) ON DELETE RESTRICT,
  target_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('account.updated', 'admin.bootstrap')),
  role_changed BOOLEAN NOT NULL DEFAULT FALSE,
  active_changed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
