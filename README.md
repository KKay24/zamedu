# ZAMEDU — Multi-Tenant School & Education Management SaaS

Production-grade multi-tenant EdTech platform supporting ECE, Primary, Secondary, Colleges, Universities, and Vocational institutions across Zambia and Africa.

## Repository Structure

```text
zamedu/
├── apps/
│   ├── web/                          # Frontend — React 19 + TypeScript + Vite + Tailwind CSS
│   │   └── src/
│   │       ├── components/
│   │       │   ├── layout/           # AppShell (RBAC-filtered sidebar, institution branding, bell)
│   │       │   └── ui/               # Reusable UI primitives
│   │       ├── lib/                  # Auth context, navigation-access rules, helpers
│   │       ├── pages/
│   │       │   ├── auth/             # LoginPage
│   │       │   ├── platform/         # Dashboard, Tenants, Institutions, Onboarding, RBAC, Audit, SaaS Ops
│   │       │   ├── students/         # Students, Admissions
│   │       │   ├── academics/        # Academics, Curriculum & Timetables, Attendance, Exams, Report Cards
│   │       │   ├── finance/          # Finance & School Fees
│   │       │   ├── communications/   # Notifications & Announcements
│   │       │   ├── portals/          # Parent, Teacher & Student Portals
│   │       │   └── index.ts          # Barrel exports
│   │       ├── App.tsx               # Route configuration & ProtectedRoute guards
│   │       └── main.tsx
│   │
│   ├── api/                          # Backend — NestJS + Prisma ORM + PostgreSQL 16 (RLS)
│   │   ├── prisma/                   # schema.prisma, migrations (14), seed.ts
│   │   ├── src/
│   │   │   ├── common/               # crypto, decorators, guards (JWT, TenantContext, Permissions), types
│   │   │   ├── prisma/               # PrismaModule & RLS-aware PrismaService
│   │   │   ├── modules/              # 23 NestJS domain modules, each structured consistently:
│   │   │   │   └── <module>/
│   │   │   │       ├── <module>.module.ts
│   │   │   │       ├── <module>.controller.ts
│   │   │   │       ├── <module>.service.ts
│   │   │   │       └── dto/<module>.dto.ts
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── test/                     # Vitest integration, security, RLS & scale tests
│   │
│   ├── mobile/                       # Mobile — React Native (Expo Router) + SQLite Offline Sync
│   │   ├── app/                      # File-based routes (login + role-adaptive tabs)
│   │   ├── src/                      # SQLite store, sync engine, secure storage, push notifications
│   │   └── test/                     # Offline sync unit tests
│   │
│   └── worker/                       # Background Worker — BullMQ + Redis
│
├── packages/                         # Shared Workspace Packages
│   ├── types/                        # Domain enums, permission codes, DTO interfaces
│   ├── validation/                   # Shared Zod validation schemas
│   ├── api-client/                   # Typed HTTP client with refresh-token rotation
│   ├── ui/                           # Shared design tokens
│   ├── utils/                        # Currency, date, locale & formatting helpers
│   └── config/                       # Shared tsconfig bases
│
├── infrastructure/
│   ├── docker/                       # Multi-stage Dockerfiles, nginx.conf, docker-compose(.prod).yml
│   ├── database/                     # init.sql (zamedu_app RLS role), backup.sh, restore.sh
│   └── monitoring/                   # Prometheus config & alert rules
│
├── docs/                             # Architecture, Environment, Progress & Runbook
└── .github/workflows/                # CI & container release CD pipelines
```

## Quick Start

```bash
# Install dependencies
corepack pnpm install

# Generate Prisma Client & apply migrations
corepack pnpm --filter @zamedu/api db:generate
corepack pnpm --filter @zamedu/api db:migrate:deploy
corepack pnpm --filter @zamedu/api db:seed

# Start Backend API (http://localhost:4000/api/v1)
corepack pnpm --filter @zamedu/api dev

# Start Frontend Web App (http://localhost:5173)
corepack pnpm --filter @zamedu/web dev

# Start Mobile App (Expo)
corepack pnpm --filter @zamedu/mobile dev
```

## Verification

```bash
corepack pnpm -r typecheck && corepack pnpm -r build
corepack pnpm --filter @zamedu/mobile test
corepack pnpm --filter @zamedu/api test
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Environment Variables](docs/ENVIRONMENT.md)
- [Deployment & Pilot Runbook](docs/DEPLOYMENT_AND_PILOT_RUNBOOK.md)
- [Implementation Progress](docs/IMPLEMENTATION_PROGRESS.md)
