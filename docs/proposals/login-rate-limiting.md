# Proposed login rate limiting

The draft limiter counts login attempts separately by client IP and canonical
email, using fixed 15-minute windows. The initial proposal allows 30 attempts per
IP and five per account per window; these thresholds require product and security
review. The database stores keyed HMAC digests rather than raw email addresses or
IP addresses. A dedicated randomly generated secret is required and must be
managed separately from token and internal-service keys.

The SQL store uses atomic upserts in one transaction and acquires bucket locks in
a consistent order. Its tests use an in-memory PostgreSQL database; separate
connections, overload behavior, production retention and cleanup are not yet
verified. Rate-limiting storage failures must fail closed and be reported as an
availability problem, not silently bypassed.

The caller must supply a client address from a trusted network configuration.
Never trust an arbitrary `X-Forwarded-For` header. Behind a reverse proxy, use
an explicitly configured trusted-proxy design; otherwise all users may share the
proxy's limit, and an attacker may cause denial of service for other users. Account
limits can also be abused to temporarily lock out a known account. Decide recovery,
alerting and thresholds with the team. Rotating the HMAC secret resets the buckets.

The isolated authentication controller now requires the limiter and returns HTTP
429 with `Retry-After` when a bucket is exhausted. The demo uses the direct peer
address and the temporary database. It is not yet connected to the main application.
Use the draft SQL only with a disposable test database until the team approves a
real migration. Expired rows require an agreed, bounded cleanup process.
