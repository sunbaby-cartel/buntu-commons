# Login domain foundation

The login component accepts an account reader and token signer as dependencies.
It looks up the account, verifies its password hash, checks that it is active and
issues a short-lived access token. Wrong passwords, missing accounts and inactive
accounts receive the same domain result. Missing accounts still run a password
hash verification against a randomly generated dummy hash to reduce one source
of timing differences. This does not guarantee indistinguishable timing.

Tests use an in-memory fake account reader; an HTTP controller is tested in
isolation but no login route or real account storage is connected to the main app.
Login now uses the same proposed email normalization as registration;
the eventual adapter and database constraint must match it. The HTTP layer must
return a generic credential error while
handling database outages separately. The route must add request validation,
rate limiting and safe logging before use. The user schema and error contract
remain subject to team review.
