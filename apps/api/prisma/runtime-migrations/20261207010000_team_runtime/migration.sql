-- Additive bridge for the already deployed Buntu tables. No resets, renames or unrelated tables.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "authVersion" integer NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Resource" ADD COLUMN IF NOT EXISTS "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Resource" ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "CheckInToken" ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "CheckInToken" ADD COLUMN IF NOT EXISTS "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX IF NOT EXISTS "CheckInToken_id_key" ON "CheckInToken" (id);
ALTER TABLE "WsTicket" ADD COLUMN IF NOT EXISTS "authVersion" integer NOT NULL DEFAULT 0;
ALTER TABLE "OutboxEvent" ADD COLUMN IF NOT EXISTS "lastError" text;
CREATE TABLE IF NOT EXISTS "BuntuRuntimeAudit" (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "actorId" uuid NOT NULL,
 "targetId" uuid NOT NULL, action text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}',
 "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS auth_rate_limits (
 bucket_key text PRIMARY KEY CHECK (bucket_key ~ '^[a-f0-9]{64}$'),
 hit_count integer NOT NULL CHECK (hit_count > 0), expires_at timestamptz NOT NULL
);
