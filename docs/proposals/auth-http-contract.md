# Proposed authentication HTTP contract

**Draft for team review.** The controller exists and is tested with fake account
storage in a separate test app. It is not registered in the main application and
these routes are not available from the running API. Coordinate with Members 1,
3 and 5 before adopting the paths, validation or response shapes.

With the existing API prefix, proposed routes are:

| Method and path | Request | Proposed response |
| --- | --- | --- |
| `POST /api/v1/auth/register` | JSON `displayName` or `name`, plus `email` and `password`; no extra fields | `202` and a generic accepted message for a new or duplicate email; `400` for invalid input. |
| `POST /api/v1/auth/login` | JSON `email`, `password`; no extra fields | `200` and `{ "accessToken": "...", "user": { ... } }`; `400` for malformed input; `401` for invalid credentials; `429` when the login limit is exceeded. |

Successful responses carry `Cache-Control: no-store`. Database failures propagate
as server errors without exposing database details in the response. This draft
does not implement logout or email verification, or guarantee
that account enumeration is impossible. See the registration and login design
documents for the input policy, limitations and required abuse controls.
The login user object contains only ID, name, email, role and active status; it
never contains the password hash or authentication version. Authorization still
checks the current database state for every protected request.
The current frontend expects registration to return a token and user immediately;
the API instead returns a generic 202 response for both new and duplicate accounts.
The frontend must handle that response and send the user to sign in. Its password
length guidance also needs to match the API's proposed 15-character minimum.

Before wiring these into the real application, add persistent account storage,
review canonical email and unique constraints, set validated token configuration,
review login limits and implement registration rate limiting and request size limits,
agree the response contract and test the full flow on a disposable database.
