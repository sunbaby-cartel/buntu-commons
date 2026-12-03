# Login domain foundation

The login component accepts an account reader and token signer as dependencies.
It looks up the account, verifies its password hash, checks that it is active and
issues a short-lived access token. Wrong passwords, missing accounts and inactive
accounts receive the same domain result. Missing accounts still run a password
hash verification against a randomly generated dummy hash to reduce one source
of timing differences. This does not guarantee indistinguishable timing.

Tests use both fake account readers and a disposable in-memory PostgreSQL database;
no login route or account storage is connected to the main app.
Login now uses the same proposed email normalization as registration;
the eventual adapter and database constraint must match it. The HTTP layer must
return a generic credential error while
handling database outages separately. The isolated route validates requests and
uses the proposed login rate limiter. Proxy handling, safe logging, request-size
limits, operational monitoring, the user schema and error contract still require
review before use in the real application.
