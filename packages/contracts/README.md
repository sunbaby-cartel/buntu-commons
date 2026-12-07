# Shared API contracts

These draft TypeScript types describe the expected shapes of accounts, locations,
resources, availability, realtime events, paginated responses and selected authentication responses. The API
reuses the role and response types; frontend and API owners should agree changes
before adopting them. The frontend resolves these type-only imports directly to
the shared source through its TypeScript configuration.

After installing API dependencies, build the contracts from the repository root:

```bash
npm --prefix apps/api run build:contracts
```

The API's `build` and `dev` commands run this step automatically. Generated
`dist` files are ignored by Git. The API uses type-only imports from the generated
declaration file. Run `npm run install:web` at the repository root to install the
frontend with a local package copy, avoiding Windows symlink requirements. The
frontend uses the source for types, so it does not depend on an older copied
declaration. Rebuild the API contracts after changes while its dev server runs.

TypeScript types do not validate incoming network data at runtime. The API must
continue checking untrusted inputs and enforcing authorization independently.
Realtime event version numbers must be positive safe integers on JavaScript
consumers; the producer and realtime owners must agree and validate numeric limits.
