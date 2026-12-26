# ZAMEDU System Architecture

## 1. Modular Monolith Design
ZAMEDU is structured as a pnpm + Turborepo monorepo using a **modular monolith** backend (`apps/api`) so domain boundaries remain strict without premature distributed-systems overhead.

```text
zamedu/
├── apps/
│   ├── api/                 # Backend — NestJS REST API + Prisma ORM + PostgreSQL RLS
│   │   └── src/
│   │       ├── common/      # crypto, decorators, guards, types
│   │       ├── prisma/      # PrismaModule & RLS-aware PrismaService
│   │       └── modules/     # Consistent layout: <mod>.{module,controller,service}.ts + dto/<mod>.dto.ts
│   ├── web/                 # Frontend — React + Vite + Tailwind CSS + TanStack Query + Recharts
│   │   └── src/
│   │       ├── components/  # layout/AppShell.tsx, ui/primitives.tsx
│   │       ├── lib/         # auth-context.tsx, navigation-access.ts, cn.ts
│   │       └── pages/       # Domain folders: auth/, platform/, students/, academics/, finance/, communications/, portals/
│   ├── worker/              # BullMQ background job processor (Redis)
│   └── mobile/              # React Native (Expo Router) + SQLite offline sync
├── packages/
│   ├── types/               # Shared domain enums, permission codes, API DTO types
│   ├── validation/          # Shared Zod schemas (used across frontend forms & clients)
│   ├── api-client/          # Typed HTTP client with automatic refresh-token rotation
│   ├── ui/                  # Shared ZAMEDU design tokens
│   ├── utils/               # Shared currency, date, slug, and Zambian/African locale helpers
│   └── config/              # Shared TypeScript configurations
├── infrastructure/
│   ├── docker/              # docker-compose(.prod).yml, nginx.conf & production Dockerfiles
│   ├── database/            # init.sql (zamedu_app NOBYPASSRLS), backup.sh, restore.sh
│   └── monitoring/          # Prometheus scrape config & alert-rules.yml
└── docs/                    # Progress log, architecture, environment & deployment runbook
```

## 2. Defense-in-Depth Multi-Tenancy
ZAMEDU uses a **shared PostgreSQL database and shared schema** with four layers of tenant isolation:

1. **Identity & Membership Verification (`TenantContextGuard`)**:
   - The backend never trusts `X-Tenant-Id` or `X-Institution-Id` supplied by clients.
   - Every non-platform request validates an active `Membership` row in PostgreSQL matching `(userId, tenantId)` and optional `(tenantId, institutionId)`.
   - Any cross-tenant header forgery returns `403 Forbidden` and appends a `SECURITY.CROSS_TENANT_ACCESS_BLOCKED` record to `audit_logs`.
2. **Granular Permission Authorization (`PermissionsGuard`)**:
   - Effective permissions are computed from PostgreSQL `Membership -> MembershipRole -> Role -> RolePermission -> Permission`.
   - Endpoints declare `@RequirePermissions(...)` rather than hardcoding role names.
3. **PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`)**:
   - The NestJS runtime connects using the dedicated `zamedu_app` role (`NOSUPERUSER NOBYPASSRLS`) via `DATABASE_APP_URL`.
   - Every tenant-scoped database transaction calls `PrismaService.withTenantContext(tenantId, fn)`, which sets transaction-local `set_config('app.current_tenant_id', tenantId, true)` and `set_config('app.bypass_rls', 'off', true)`.
   - Policies fail closed: without a valid tenant context, queries against tenant-scoped tables return zero rows and writes are rejected by PostgreSQL.
4. **Database Composite Foreign Keys**:
   - Child tables (e.g., `campuses`, `memberships`, `membership_roles`) reference parent tables via composite foreign keys including `tenant_id` (such as `(tenant_id, institution_id) -> institutions(tenant_id, id)`), making cross-tenant relational links impossible even at the SQL layer.

## 3. Authentication & Session Security
- **Password Hashing**: Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`).
- **Refresh Token Rotation & Replay Detection**:
  - Refresh tokens are opaque 48-byte random values stored strictly as SHA-256 hashes alongside a `familyId`.
  - Presenting a previously rotated refresh token revokes the entire token family (committed prior to returning `401`) and logs `AUTH.REFRESH_TOKEN_REUSE_DETECTED`.
- **MFA (TOTP)**: Secrets are encrypted at rest with AES-256-GCM (`MFA_ENCRYPTION_KEY`) and verified via short-lived challenge tokens (`typ: 'mfa_challenge'`).
- **Brute-Force Protection**: Global & route-level throttling via `@nestjs/throttler` plus per-account lockout after 5 consecutive failed logins.
