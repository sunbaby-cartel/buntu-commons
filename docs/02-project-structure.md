# Project structure — team runtime

This is one repository with independently locked npm packages and a separate Cargo crate. It deliberately preserves the team's package boundaries rather than silently replacing them with the reference repository's npm-workspaces configuration.

```text
buntu-commons/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.ts / configure-app.ts / app.module.ts
│   │   │   ├── auth/              # Existing security/domain/controller implementations
│   │   │   ├── users/             # Account administration and first-admin rules
│   │   │   ├── locations/ / resources/ / catalog/
│   │   │   ├── bookings/ / check-in/  # Prisma booking and arrival lifecycle
│   │   │   ├── runtime/           # Production Prisma adapters and DI/security composition
│   │   │   ├── database/          # Existing SQL boundary and verified-TLS configuration
│   │   │   ├── prisma/            # Prisma lifecycle, UTC session and transaction settings
│   │   │   ├── events/            # Transactional event helper and outbox delivery worker
│   │   │   ├── common/            # Sanitized API/database errors
│   │   │   └── seed.ts / bootstrap-admin.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── runtime-migrations/ # Active baseline + additive team bridge
│   │   │   └── migrations/        # Preserved earlier alternative; not the active path
│   │   ├── prisma.config.ts       # Selects runtime-migrations and verified TLS
│   │   ├── certs/                 # Public Supabase root CA, not a private key
│   │   ├── test/                  # Node tests, isolated stores/PGlite and runtime composition
│   │   └── package.json / package-lock.json
│   ├── web/
│   │   ├── src/
│   │   │   ├── main.tsx / App.tsx
│   │   │   ├── app/               # Authentication context and theme selection
│   │   │   ├── components/        # Resource card
│   │   │   ├── features/
│   │   │   │   ├── auth/ / board/ / spaces/ / bookings/
│   │   │   │   └── staff/ / admin/
│   │   │   ├── lib/               # HTTP, public API base, time and WebSocket helpers
│   │   │   └── styles.css
│   │   └── package.json / package-lock.json / vite.config.ts
│   └── realtime/
│       ├── Cargo.toml / Cargo.lock
│       ├── src/main.rs            # Environment and server lifecycle
│       ├── src/lib.rs             # Authenticated intake, tickets, native WebSocket fan-out
│       └── tests/security.rs
├── packages/contracts/            # DTOs, event types, JSON schema and shared fixtures
├── scripts/                       # Dev lifecycle, smoke, captures and documentation checking
├── tests/tooling/                  # Safe smoke-runner checks
├── tests/                         # Also contains preserved reference integration fixtures
├── docs/                          # Current guides, evidence, team ownership and older proposals
├── package.json / package-lock.json # Root orchestration and verification tools
└── vercel.json                    # Frontend-only static hosting configuration; not a deployment
```

Generated Prisma code, `dist`, `node_modules`, Rust `target`, private `.env`, `.local` receipts/logs and browser traces are ignored. No runtime secrets belong in the shared contracts or `VITE_` settings.

The existing SQL adapters and their independent tests remain available. Production account/catalog persistence uses the new Prisma adapters against the already deployed Buntu tables; it does not deploy a second disconnected set of draft account/catalog tables. See [verification](verification.md).
