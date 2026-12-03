# Realtime connection-ticket proposal

The API has an independent ticket component for discussion with Member 4. It
creates a random, short-lived bearer ticket and stores only its SHA-256 digest.
The API must authorize the caller before issuing one; raw tickets must not appear
in logs, URLs, analytics, or database records. A ticket expires after 30 seconds.

The ticket store is an interface, not a database implementation. Its
`consumeActive` operation must atomically check expiry, unused state and the
account's active status and authentication version, and mark the ticket consumed.
A version change prevents redemption of a ticket issued before revocation. A read followed by an
unprotected update would allow concurrent replays. Database integration tests
must verify concurrent redemption, account deactivation and version changes using a disposable
database. The current tests exercise only a fake store and do not prove that a
real database adapter is atomic.

Member 4 must agree how the realtime service authenticates to the API, receives
and sends the ticket, handles timeouts, and limits existing connections after
account changes. No WebSocket endpoint or internal ticket-consumption API exists
yet; clients must not depend on this draft interface as an established protocol.
