-- DRAFT FOR REVIEW ONLY. Do not apply to a shared or persistent database.
-- Tests may use a newly created disposable in-memory database.
-- Member 3 must integrate and verify a real migration against the shared schema.
CREATE TYPE account_role AS ENUM ('MEMBER', 'STAFF', 'ADMIN');

CREATE TABLE accounts (
  id UUID PRIMARY KEY,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) > 0),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
  password_hash TEXT NOT NULL CHECK (password_hash <> ''),
  role account_role NOT NULL DEFAULT 'MEMBER',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  auth_version INTEGER NOT NULL DEFAULT 0 CHECK (auth_version >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Deliberately absent: booking relationships, account audit history, access-ticket
-- persistence and the transactional last-active-admin invariant. These require
-- coordination with the owners of the corresponding shared components.
