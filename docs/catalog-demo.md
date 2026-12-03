# Temporary local catalog demo

This extends the temporary authentication demo with account, location and resource
administration. It is a local development demonstration, not the main API. Its
database is in memory and is discarded when the server stops. The sample password
below is public: never use a real password or personal data in this demo.

From Git Bash in the repository root, install API dependencies if needed:

```bash
npm --prefix apps/api ci
```

Start the demo with an explicitly enabled **sample** administrator:

```bash
BUNTU_DEMO_ENABLE_CATALOG=1 \
BUNTU_DEMO_ADMIN_EMAIL='judith@example.test' \
BUNTU_DEMO_ADMIN_PASSWORD='demo administrator passphrase' \
npm --prefix apps/api run demo:auth
```

Leave this terminal running. In a second Git Bash terminal, sign in and keep the
token in that terminal. Do not print or share the token.

```bash
ADMIN_LOGIN=$(curl -fsS -X POST http://127.0.0.1:3101/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"judith@example.test","password":"demo administrator passphrase"}')
ADMIN_TOKEN=$(printf '%s' "$ADMIN_LOGIN" | node -e 'let s=""; process.stdin.on("data", c => s += c); process.stdin.on("end", () => process.stdout.write(JSON.parse(s).accessToken));')
```

Create a location, and save its ID so it can be used for a resource:

```bash
LOCATION_RESPONSE=$(curl -fsS -X POST http://127.0.0.1:3101/api/v1/locations \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Nairobi Hub","timezone":"Africa/Nairobi"}')
LOCATION_ID=$(printf '%s' "$LOCATION_RESPONSE" | node -e 'let s=""; process.stdin.on("data", c => s += c); process.stdin.on("end", () => process.stdout.write(JSON.parse(s).id));')
```

Create a desk at that location and list resources:

```bash
curl -i -X POST http://127.0.0.1:3101/api/v1/resources \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"locationId\":\"$LOCATION_ID\",\"name\":\"Desk 1\",\"type\":\"DESK\"}"

curl -i http://127.0.0.1:3101/api/v1/resources \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

Both requests should succeed. Requesting `/api/v1/resources/availability` returns
HTTP 503 because booking-based availability is not implemented; it must not be
treated as an indication that a resource is free. The queued event records do not
yet have a running delivery service. Press **Ctrl+C** in the server terminal to
stop; all demo data is removed. For another port, set `BUNTU_DEMO_PORT` alongside
the other environment variables and update the URLs.
