# Dependency changes and installation decisions

The team's independent root/API/frontend lock files were retained. Use npm ci / per-package install scripts; do not substitute another package manager or remove teammates' domain dependencies.

| Package boundary | Added/adjusted dependency | Locked version |
| ---------------- | ------------------------- | -------------- |
| root             | `@playwright/test`        | 1.65.1         |
| root             | `ws`                      | 8.23.1         |
| root             | `prettier`                | 3.10.1         |
| apps/api         | `@nestjs/testing`         | 12.6.3         |
| apps/api         | `effect`                  | 3.22.5         |
| apps/web         | `@types/node`             | 26.6.11        |

- Nest testing supports a real AppModule composition regression, not a mocked route-exists claim.
- Playwright captures real browser/network state; ws exercises actual Rust clients; Prettier formatted changed/new code rather than rewriting all team source.
- Explicit frontend Node typings support Node imports in vite.config. Missing types were caught by the full build.
- Effect is a compatible transitive 3.x security override for Prisma CLI/config. Existing Prisma 7 remains; no forced major downgrade was accepted.
- Missing Cargo manifests/lock were restored. Generated target and Prisma output are not committed.
- The Supabase root certificate is public trust material, not a credential. Runtime transport verifies TLS and uses UTC.

Root/API/frontend audits returned zero known vulnerabilities on 7 December 2026 after the correction. This is point-in-time evidence, not a permanent guarantee. Complete pre-existing dependency lists remain in the package manifests and lock files.
