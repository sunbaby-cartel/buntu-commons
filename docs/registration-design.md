# Member registration foundation

The registration domain component accepts a display name, email and password. It
rejects unexpected properties such as `role` or `active`; the storage interface
can create only a member account and must enforce that restriction in its database
implementation. Passwords are hashed before they reach storage. A duplicate email
and a newly created account return the same domain result, although this alone does
not remove all timing or other account-enumeration risks.

For team review, the current proposed policy trims and lowercases email addresses
and validates them using Zod's email format. It trims display names and permits up
to 120 characters. Passwords must contain at least 15 Unicode code points and at
most 1024 UTF-8 bytes; spaces are not trimmed and no composition rules are added.
Login uses the same email canonicalization. The database's unique constraint must
use compatible semantics. Agree on supported email addresses, the effect of
lowercasing the local part, Unicode, and data limits with Member 3 before deploying.

The current component does not implement email verification, a compromised-password
blocklist, rate limiting, a registered HTTP endpoint, or a real account store.
An HTTP controller is tested in isolation; see [the proposed contract](proposals/auth-http-contract.md).
These must be addressed before presenting registration as production-ready. A
database adapter must enforce uniqueness atomically, map duplicate-key conflicts to
the duplicate result, and never let client input choose a privileged role. Storage
errors must propagate without exposing internals to API clients. Integration tests
must exercise concurrent requests on a disposable database.
