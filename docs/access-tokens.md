# Access-token foundation

The API can now sign and verify short-lived access tokens using the `jose`
library. This is a building block only: no login endpoint, authentication guard,
database account lookup, logout, or protected routes are implemented yet.

An access token carries the account ID and an authentication-version counter,
not passwords or account roles. The verifier requires the intended issuer,
audience, token type, signature algorithm, issued-at time and expiration. It
rejects tokens with missing or malformed identity claims, an excessive lifetime,
an invalid signature, or the wrong context. The maximum configured lifetime is
15 minutes. A token is signed, not encrypted: never put sensitive personal data
in its payload.

The signing key must be a randomly generated secret of at least 32 bytes encoded
as unpadded base64url. For example, generate one locally with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
Keep the output in a secret store or ignored local environment file, never in Git,
logs, screenshots, or messages. The constructor can check encoding and length,
but it cannot determine whether a secret was generated randomly. The application
must eventually fail to start if its real configuration is absent or invalid.

An authorization component now defines how to consult an account reader on each
request, compare its active status and authentication version, and check its
current role against an explicit list. Its tests use a fake reader; there is no
database adapter or route guard yet. Database failures are allowed to propagate so
the eventual HTTP layer can distinguish a service outage from invalid credentials.
Signature verification alone does not implement revocation or access control.
Key rotation, safe client storage, HTTPS and cross-service trust are deployment
and integration decisions that still need agreement and tests.

See [OWASP's JWT guidance](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
for context on verification and token risks.
