# Realtime connection-ticket proposal

The API has an independent ticket component for discussion with Member 4. It
creates a random, short-lived bearer ticket and stores only its SHA-256 digest.
The API must authorize the caller before issuing one; raw tickets must not appear
in logs, URLs, analytics, or database records. A ticket expires after 30 seconds.

The ticket store now has a provisional SQL adapter for the draft account and
ticket schema. Its
`consumeActive` operation must atomically check expiry, unused state and the
account's active status and authentication version, and mark the ticket consumed.
A version change prevents redemption of a ticket issued before revocation. A read followed by an
unprotected update would allow concurrent replays. Database integration tests
must verify concurrent redemption, account deactivation and version changes using a disposable
database. Tests exercise a fake store and a disposable in-memory PostgreSQL
instance; they do not prove the adapter's behavior across separate server
connections. The database schema is not an approved migration.

Draft HTTP controllers can issue a ticket to an authenticated user and accept it
from an internal service authenticated with a separate random secret. They are
tested in an isolated app with a fake store and are not registered in the running
API. The internal secret must be generated randomly (at least 32 bytes encoded as
unpadded base64url), be distinct from the JWT signing key, and be stored securely.
The API and realtime service must communicate over an authenticated protected
channel; possession of the shared secret alone is not a transport security plan.
The draft consume response contains `userId` and an ISO `connectionExpiresAt`
at most 60 seconds after consumption, matching the current realtime service's
expected field. Existing connections can therefore remain open for up to that
period after an account changes; agree a stronger revocation mechanism if needed.

Member 4 must agree the complete protocol, secret provisioning and rotation,
timeouts, rate limits, and handling of existing connections after account changes.
No WebSocket service is connected; clients must not depend on this draft interface
as an established protocol.
