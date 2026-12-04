# Shared API contracts

These draft TypeScript types describe the expected shapes of accounts, locations,
resources, availability, realtime events, paginated responses and selected authentication responses. The API
reuses the role and response types; frontend and API owners should agree changes
before adopting them. The frontend is not connected to this package yet.

After installing API dependencies, build the contracts from the repository root:

```bash
npm --prefix apps/api run build:contracts
```

The API's `build` and `dev` commands run this step automatically. Generated
`dist` files are ignored by Git. The current API uses type-only imports from the
generated declaration file; no npm workspace links or published package are
required. The team can agree on a packaging strategy for frontend consumption.
Rebuild the contracts after changing them while a development server is running.

TypeScript types do not validate incoming network data at runtime. The API must
continue checking untrusted inputs and enforcing authorization independently.
Realtime event version numbers must be positive safe integers on JavaScript
consumers; the producer and realtime owners must agree and validate numeric limits.
