# Password storage foundation

The API has a password hashing helper, but no registration, login, user database,
or session endpoints yet. Do not treat the helper alone as an authentication system.

Passwords are hashed using Node.js's asynchronous scrypt implementation with a
random 16-byte salt for every hash. The work factors (N=16384, r=8, p=5) are one
of the options in the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
The stored string identifies the algorithm, format version, parameters, salt and
derived key. Its parser accepts only the supported version and exact parameters,
and rejects malformed or non-canonical encodings. Comparisons use Node's
timing-safe comparison after checking the key length.

The helper does not decide account password strength: a future registration
endpoint must apply an agreed policy separately. Passwords are not silently
trimmed or truncated; the helper limits input to 1024 UTF-8 bytes. Passwords and
hashes must not be written to logs or returned in API responses. In a later format
upgrade, explicitly support verifying the old version and rehashing on login.

Hashing is intentionally costly. Before production, benchmark it under realistic
load and add rate limiting and resource limits to authentication endpoints. A
complete implementation must also address secure sessions, account enumeration,
authorization, database failures, secret management and deployment security.
