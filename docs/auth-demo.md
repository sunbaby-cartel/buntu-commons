# Temporary local authentication demo

This separate demo runs registration, login and a protected profile route against
a newly created in-memory PostgreSQL database. It binds only to `127.0.0.1` and
generates a fresh token-signing key at startup. All accounts and tokens disappear
when it stops. It is not connected to the team's database or the main API, and it
is not production-ready: registration abuse limits, real deployment and database
integration are still unfinished. Its login route has temporary rate limits. Do
not use real personal details or passwords in this demo.

From Git Bash in the repository root, install the API dependencies and start it:

```bash
npm --prefix apps/api ci
npm --prefix apps/api run demo:auth
```

Leave that terminal open. In a second Git Bash terminal, register a sample member:

```bash
curl -i -X POST http://127.0.0.1:3101/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"displayName":"Judith Kerubo","email":"judith@example.test","password":"correct horse battery staple"}'
```

The response should be HTTP 202. Sign in and save the temporary token in your
terminal session:

```bash
LOGIN_RESPONSE=$(curl -fsS -X POST http://127.0.0.1:3101/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"judith@example.test","password":"correct horse battery staple"}')
TOKEN=$(printf '%s' "$LOGIN_RESPONSE" | node -e 'let s=""; process.stdin.on("data", c => s += c); process.stdin.on("end", () => process.stdout.write(JSON.parse(s).accessToken));')
```

Compare a request with the token to one without it:

```bash
curl -i http://127.0.0.1:3101/api/v1/demo/profile -H "Authorization: Bearer $TOKEN"
curl -i http://127.0.0.1:3101/api/v1/demo/profile
```

The first should return HTTP 200 and a `MEMBER` role; the second should return
HTTP 401. Do not share tokens. To stop, select the demo terminal and press
**Ctrl+C**. If port 3101 is already in use, start it on another port, for example
`BUNTU_DEMO_PORT=3102 npm --prefix apps/api run demo:auth`, and replace `3101`
in the requests above.
