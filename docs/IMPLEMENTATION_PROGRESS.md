# ZAMEDU — Implementation Progress Log

This document tracks incremental development milestones across the ZAMEDU multi-tenant Education Management SaaS platform.

---

## Milestone 1 — Phase 1: Platform Foundation (Completed)

**Date:** 2026-12-17  
**Status:** Complete & Verified (All builds, typechecks, migrations, seeds, and security/RLS isolation tests passing)

### Features Implemented
1. **Monorepo & Infrastructure**
   - Configured pnpm + Turborepo monorepo with shared workspace packages (`@zamedu/types`, `@zamedu/validation`, `@zamedu/api-client`, `@zamedu/ui`, `@zamedu/utils`, `@zamedu/config`) and applications (`apps/api`, `apps/web`, `apps/worker`, `apps/mobile` placeholder for Phase 6).
   - Added Docker Compose stack (`infrastructure/docker/docker-compose.yml`) for PostgreSQL 16, Redis 7, and S3-compatible MinIO, Dockerfiles (`Dockerfile.api`, `Dockerfile.web`), Prometheus config, and GitHub Actions CI pipeline (`.github/workflows/ci.yml`).
   - Created PostgreSQL bootstrap script (`infrastructure/database/init.sql`) provisioning the non-superuser `zamedu_app` runtime role (`NOSUPERUSER NOBYPASSRLS`) for database-enforced Row-Level Security.

2. **Database Schema, Composite Integrity & PostgreSQL RLS**
   - Implemented foundational Prisma schema with UUID primary keys, indexes, unique constraints, and composite foreign keys (`(tenant_id, institution_id)` and `(tenant_id, membership_id)`) to prevent accidental cross-tenant links at the database level:
     - `Tenant`, `Institution`, `Campus`
     - `User`, `RefreshToken`, `PasswordResetToken`
     - `Permission`, `Role`, `RolePermission`, `UserPlatformRole`, `Membership`, `MembershipRole`
     - `AuditLog`, `Plan`, `Subscription`
   - Created and applied Prisma migrations:
     - `20261217075752_phase1_foundation`
     - `20261217080000_enable_postgresql_rls` (enables `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on `tenants`, `institutions`, `campuses`, `memberships`, `membership_roles`, `roles`, `audit_logs`, and `subscriptions`).
   - Implemented idempotent `prisma/seed.ts` separating core catalog seeding (30 permissions, 19 platform/institution/external system roles, 3 SaaS plans) from gated development/demo data (`ZAMEDU_ALLOW_DEMO_SEED=true` and `NODE_ENV !== 'production'`).

3. **NestJS Modular Monolith Backend (`apps/api`)**
   - `PrismaModule`: Runtime connection via `DATABASE_APP_URL` (`zamedu_app`), providing transaction-scoped `withTenantContext(tenantId, fn)` (`SET LOCAL app.current_tenant_id`) and explicit `withPlatformContext(fn)`.
   - `AuthModule`: Argon2id password hashing, JWT access tokens, opaque refresh tokens with rotation and family-wide revocation on replay detection, account lockout after 5 failed attempts, TOTP MFA setup/enable/verify with AES-256-GCM secret encryption, and single-use password reset flow.
   - Global Security Pipeline: `Helmet`, strict CORS allowlist, `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`), `@nestjs/throttler` rate limiting, `JwtAuthGuard`, `TenantContextGuard` (never trusts client-supplied tenant/institution headers; always validates active membership in PostgreSQL and logs blocked cross-tenant attempts), and `PermissionsGuard`.
   - `TenantsModule`: Platform KPI overview (`/tenants/platform/overview`), tenant CRUD, plan/subscription tracking.
   - `InstitutionsModule`: Multi-sector institution CRUD (ECE, Primary, Secondary, Combined, College, University, Vocational) and atomic multi-step onboarding endpoint (`POST /institutions/onboard`).
   - `CampusesModule`: Multi-campus CRUD enforced by RLS and composite FKs.
   - `AccessControlModule`: Permissions catalog, role listing, custom role creation, and live permission matrix updates (`PUT /access-control/roles/:id/permissions`).
   - `UsersModule`: Tenant-scoped and platform-scoped user management and role assignment.
   - `AuditLogsModule`: Immutable security & governance audit log recording and filtered querying.
   - `HealthModule`: Database-backed health endpoint (`/api/v1/health`).

4. **React Super Admin Dashboard & Institution Onboarding Workflow (`apps/web`)**
   - Implemented ZAMEDU brand design system (`#173B65` Navy, `#2563EB` Blue, `#0D9488` Teal, `#F8FAFC` Canvas) with responsive sidebar, top navigation, breadcrumbs, MFA configuration modal, and active tenant switcher.
   - Built live API-connected pages:
     - **Login & MFA Verification** (`LoginPage.tsx`)
     - **Super Admin Control Center** (`DashboardPage.tsx`) with KPI cards, Recharts sector distribution chart, recent organisations, and security audit trail
     - **Subscribing Organisations Directory** (`TenantsPage.tsx`) with search, status filters, pagination, creation modal, and suspend/reactivate controls
     - **Institutions & Campuses Directory** (`InstitutionsPage.tsx`) with sector filters and live campus management modal
     - **5-Step Institution Onboarding Wizard** (`OnboardingWizardPage.tsx`) validated with React Hook Form + Zod
     - **Roles & Permissions Matrix** (`AccessControlPage.tsx`) with custom role creation and live permission editing
     - **Security Audit Logs Viewer** (`AuditLogsPage.tsx`)

### Verification Results
- `corepack pnpm -r build` — Passed across all 8 buildable packages/apps (`types`, `utils`, `ui`, `validation`, `api-client`, `worker`, `api`, `web`).
- `corepack pnpm --filter @zamedu/api test` — **6/6 integration tests passed**:
  - `test/tenant-isolation.spec.ts` (3/3 passed — API cross-tenant isolation, forged header rejection + audit logging, direct PostgreSQL RLS fail-closed/read/write enforcement, and composite FK violation check)
  - `test/auth-rbac.spec.ts` (3/3 passed — Argon2id login, refresh token rotation + reuse family revocation, TOTP MFA end-to-end flow, dynamic RBAC permission guards)

---

## Milestone 2 — Phase 2: Student Management, Guardians, Admissions & Academic Structure (Completed)

**Date:** 2026-12-17  
**Status:** Complete & Verified (All builds, typechecks, migrations, RLS policies, and 10/10 integration tests passing)

### Features Implemented
1. **Configurable Academic Structure (`AcademicsModule` + `/academics`)**
   - Institution-configurable `AcademicYear`, `Term` (supports Terms, Semesters, Quarters), `EducationLevel`, `GradeLevel`, `ClassGroup`, `Stream`, and `Subject` — zero hardcoded national curricula.
   - Multi-campus class grouping with capacity tracking and enrolment counts.
2. **Student Management & Guardians (`StudentsModule`, `GuardiansModule` + `/students`)**
   - Student registration with auto-generated sequential admission numbers (`<INST_CODE>-<YEAR>-0001`), profiles, search, and status filtering.
   - Access-controlled sensitive medical and emergency fields (`bloodGroup`, `allergies`, `medicalNotes`, emergency contacts) automatically redacted unless caller holds `student.medical.read`.
   - Multi-guardian management (`Guardian` + `StudentGuardian` with primary, financial responsibility, and pickup flags).
   - Enrolment into Academic Year + Campus + Grade Level + Class Group + Stream (enforces one active enrolment per student per academic year).
   - Audited Transfer / Withdrawal / Suspension / Graduation status transitions that synchronize active enrolments.
   - **Bulk CSV Student Import** (`POST /students/import/csv`) with downloadable CSV template, file upload, row-level validation, and error summary.
   - **Institution-Branded Printable Student ID Card** preview with print support.
3. **Admissions Pipeline (`AdmissionsModule` + `/admissions`)**
   - Online/staff admission applications (`SUBMITTED` → `UNDER_REVIEW` → `APPROVED` / `REJECTED` → `ENROLLED`) with admission fee tracking (`Decimal(12,2)`) and reviewer audit notes.
   - **Atomic Conversion Workflow** (`POST /admissions/:id/convert`): converts an `APPROVED` application into a `Student`, finds-or-creates the `Guardian` and `StudentGuardian` link, creates initial `Enrollment`, and marks the application `ENROLLED` inside a single PostgreSQL transaction.
4. **Database Migrations & PostgreSQL RLS**
   - `20261217095234_phase2_students_admissions_academics` — 12 new tables with composite foreign keys `(tenant_id, ...)` preventing cross-tenant links at the database level.
   - `20261217095500_enable_phase2_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` policies across all 12 Phase 2 tables under `zamedu_app`.
   - Seeded 4 new granular permissions (`student.medical.read`, `guardian.read`, `guardian.write`, `enrollment.manage`) and development/demo academic, student, guardian, and admission records for Lusaka Heritage Academy.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all workspace packages and apps.
- `corepack pnpm --filter @zamedu/api test` — **3 test files, 10/10 integration tests passed**:
  - `test/phase2-students-academics.spec.ts` (4/4 passed — custom academic structure, student registration, medical field redaction by permission, guardian linking, enrolment + duplicate conflict, CSV bulk import, transfer sync, admissions review + atomic conversion, and Phase 2 cross-tenant API + PostgreSQL RLS + composite FK tests)
  - `test/tenant-isolation.spec.ts` (3/3 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)

---

## Milestone 3 — Phase 3: Academic Operations, Attendance, Grading, PDF Report Cards & Promotion (Completed)

**Date:** 2026-12-17  
**Status:** Complete & Verified (All builds, typechecks, migrations, RLS policies, and 14/14 integration tests passing)

### Features Implemented
1. **Curriculum Management & Tertiary Programmes (`CurriculumModule` + `/curriculum-timetables`)**
   - Multi-version `Curriculum` & `CurriculumVersion` (learning areas and learning outcomes) for K-12 institutions.
   - `Program` & `Course` (award levels, duration, credit values) for colleges, universities, and vocational institutes.
2. **Staff Profiles, Teacher Allocation & Conflict-Checked Timetables (`TimetablesModule` + `/curriculum-timetables`)**
   - `StaffProfile` directory (Teachers, Lecturers, Administrators, Support staff).
   - `ClassSubject` teacher-to-class-subject allocations and `TimetableSlot` scheduling with automated double-booking conflict detection (`409 Conflict` when same teacher or same class/stream overlaps).
3. **Attendance Management (`AttendanceModule` + `/attendance`)**
   - Daily, Class, Lecture, Practical, and Teacher `AttendanceSession` registers.
   - Fast bulk attendance submission (`POST /attendance/sessions/:id/records/bulk`) with `PRESENT`, `LATE`, `ABSENT`, `EXCUSED`.
   - Attendance correction request and supervisor approval workflow (`attendance.approve`), plus live attendance rate summary reports.
4. **Examinations, Assessment & Configurable Grading (`AssessmentsModule` + `/exams-grading`)**
   - Institution-configurable `GradingScale` + `GradeBand` definitions (e.g., A–F, ECZ 1–9, GPA 4.0).
   - Multi-component weighted `Assessment` & `AssessmentComponent` (weights validated to 100%).
   - Strict mark ceiling validation (rejects scores < 0 or > component `maxScore`).
   - Verification → Approval → Publication workflow (`assessments.approve`) that freezes `gradingScaleSnapshot` on publication and locks published results against direct overwrite (`403 Forbidden`).
5. **Report Cards (Branded PDF) & Student Promotion (`ReportCardsModule` + `/report-cards`)**
   - Automated class report card generation aggregating published assessments, class rankings, attendance totals, and frozen subject snapshots.
   - **Real Institutional-Branded PDF Generation** (`GET /report-cards/:id/pdf` via `pdfkit`).
   - Atomic **Student Promotion Workflow** (`POST /report-cards/promote`) transitioning source-year enrolments to `PROMOTED`, updating report cards, and enrolling promoted learners in the target academic year.
6. **Database Migrations & PostgreSQL RLS**
   - `20261217141911_phase3_academic_operations` — 15 new tables with composite foreign keys `(tenant_id, ...)`.
   - `20261217142200_enable_phase3_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` across all 15 Phase 3 tables under `zamedu_app`.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all packages and apps.
- `corepack pnpm --filter @zamedu/api test` — **4 test files, 14/14 integration & RLS tests passed**:
  - `test/phase3-academic-operations.spec.ts` (4/4 passed — curricula/programmes, teacher allocation & timetable double-booking detection, bulk attendance + correction approvals, maxScore validation + weighted grading + published immutability + real `%PDF-` download + promotion, and Phase 3 API + PostgreSQL RLS isolation)
  - `test/phase2-students-academics.spec.ts` (4/4 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)
  - `test/tenant-isolation.spec.ts` (3/3 passed)

---

## Milestone 4 — Phase 4: Finance, School Fees, Payment Adapters, PDF Receipts & Refunds (Completed)

**Date:** 2026-12-17  
**Status:** Complete & Verified (All builds, typechecks, migrations, RLS policies, and 18/18 integration tests passing)

### Features Implemented
1. **Fee Categories & Configurable Fee Structures (`FinanceModule` + `/finance`)**
   - Multi-currency (`ZMW`, `USD`, `ZAR`, `KES`, etc.) `FeeCategory`, `FeeStructure`, and `FeeStructureItem` supporting `TERM`, `SEMESTER`, `ANNUAL`, and `ONE_TIME` frequencies.
2. **Exact Decimal Invoicing, Discounts, Scholarships & Bursaries**
   - Base-10 integer-cent (`BigInt`) money arithmetic (`money.util.ts`) stored in PostgreSQL `Decimal(12, 2)` — eliminating IEEE-754 floating-point drift.
   - Individual & bulk class invoicing (`POST /finance/invoices`, `POST /finance/invoices/generate-class`) with sequential `INV-YYYY-XXXX` numbers and percentage/fixed `DISCOUNT`, `SCHOLARSHIP`, and `BURSARY` adjustments.
3. **Payment Provider Adapters & Settlement Security**
   - Pluggable `PaymentAdapterRegistry` covering **MTN Mobile Money**, **Airtel Money**, **Bank Transfer**, **Card**, and **Cash**.
   - Client-submitted electronic payment references ALWAYS start in `PENDING_VERIFICATION` — never treated as proof of settlement, cannot be allocated to invoices (`400`), and are excluded from settled revenue totals until confirmed server-side (`POST /finance/payments/:id/verify-settlement`).
4. **Payment Allocations & Branded PDF Payment Receipts**
   - Atomic multi-invoice allocation (`POST /finance/payments/:id/allocate`) enforcing currency match, student match, payment ceiling, and invoice balance ceiling.
   - **Official Branded PDF Receipt** (`GET /finance/payments/:id/receipt/pdf` via `pdfkit`).
5. **Two-Step Refund Approvals & Financial Reporting**
   - Separation of duties: `finance.write` requests refunds while `finance.refund.approve` (Bursar / Institution Owner) approves or rejects them, with strict refundable balance ceilings.
   - Live Financial Summary Report (`GET /finance/reports/summary`): Total Invoiced, Discounts, Settled Collections, Pending Verification, Refunds, Outstanding Balance, Collection Rate %, Payment Method breakdown, and Top Outstanding Student Balances.
6. **Database Migrations & PostgreSQL RLS**
   - `20261217151812_phase4_finance_school_fees` — 8 Finance tables with composite foreign keys `(tenant_id, ...)` and `Decimal(12, 2)` columns.
   - `20261217152000_enable_phase4_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` across all 8 Finance tables under `zamedu_app`.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all packages and apps.
- `corepack pnpm --filter @zamedu/api test` — **5 test files, 18/18 integration & RLS tests passed**:
  - `test/phase4-finance.spec.ts` (4/4 passed — exact decimal math, fee structures + scholarship invoicing, MTN MoMo settlement security + allocation + `%PDF-` receipt download, two-step refund separation of duties, and Phase 4 API + PostgreSQL RLS isolation)
  - `test/phase3-academic-operations.spec.ts` (4/4 passed)
  - `test/phase2-students-academics.spec.ts` (4/4 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)
  - `test/tenant-isolation.spec.ts` (3/3 passed)

---

## Milestone 5 — Phase 5: Parent, Teacher & Student Portals + Multi-Channel Notifications (Completed)

**Date:** 2026-12-17  
**Status:** Complete & Verified (All builds, typechecks, migrations, RLS policies, and 21/21 integration tests passing)

### Features Implemented
1. **Multi-Channel Notification Provider Adapters (`NotificationsModule` + `/notifications`)**
   - Swappable `NotificationAdapterRegistry` supporting **In-App Inbox**, **Email** (`SMTP / SendGrid / SES`), **SMS** (`Africa's Talking / Zamtel / MTN`), and **Mobile Push** (`Expo / FCM / APNs`).
   - Personal In-App Notification Inbox (`GET /notifications/inbox`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`) with live unread badge dropdown in `AppShell.tsx`.
   - Multi-channel notification dispatcher (`POST /notifications/dispatch`) recording provider name, message ID, delivery status, and security audit log entries.
   - School-wide & targeted **Announcements** (`GET/POST /notifications/announcements`) for `ALL`, `PARENTS`, `TEACHERS`, `STUDENTS`, and `STAFF`, with automatic In-App inbox fan-out to matching active institution members.
2. **Parent & Guardian Portal (`PortalsModule` + `/portal/parent`)**
   - **Strict Guardian-to-Student Enforcement** on every endpoint: verifies active `StudentGuardian` relationship against the authenticated user on every request (`403 Forbidden` + `SECURITY.UNAUTHORIZED_GUARDIAN_ACCESS` audit entry on any attempt to access an unlinked student's overview, PDF report card, PDF receipt, or messaging).
   - Linked children selector, attendance summary & recent registers, published examination results, downloadable PDF Report Cards (`GET /portals/parent/students/:studentId/report-cards/:reportCardId/pdf`), real-time fee balances, invoices, payment history, downloadable PDF Receipts (`GET /portals/parent/students/:studentId/payments/:paymentId/receipt/pdf`), school announcements, and direct school messaging (`GET/POST /portals/parent/messages`).
3. **Teacher Portal (`PortalsModule` + `/portal/teacher`)**
   - Faculty workspace linked to the authenticated user's `StaffProfile` (`GET /portals/teacher/overview`): allocated classes and subjects, enrolled student rosters grouped by class, weekly teaching timetable, recent attendance sessions & assessments, quick links to Attendance and Exams/Grading, and staff announcements.
4. **Student Portal (`PortalsModule` + `/portal/student`)**
   - Self-only student workspace linked via `Student.userId` (`GET /portals/student/overview`): personal weekly class timetable, attendance rate & breakdown, published examination results, downloadable PDF Report Cards (`GET /portals/student/report-cards/:reportCardId/pdf`, enforcing self-ownership), active curriculum & learning resources, and student announcements.
5. **Role-Aware Sign-In & Demo Seed Accounts**
   - `LoginPage.tsx` automatically routes Parents → `/portal/parent`, Teachers → `/portal/teacher`, Students → `/portal/student`, and Admins/Owners → `/`.
   - Local development seed (`ZAMEDU_ALLOW_DEMO_SEED=true`) includes demo Parent (`grace.banda@example.zm`), Teacher (`k.mwila@lusakaheritage.edu.zm`), and Student (`natasha.banda@student.lusakaheritage.edu.zm`) accounts under *Lusaka Heritage Academy*.
6. **Database Migrations & PostgreSQL RLS**
   - `20261217155055_phase5_portals_notifications` — Added `Student.userId` and 3 new tables (`notifications`, `announcements`, `portal_messages`) with composite tenant foreign keys.
   - `20261217160500_enable_phase5_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` across `notifications`, `announcements`, and `portal_messages` under `zamedu_app`.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all packages and apps (zero TypeScript or build errors).
- `corepack pnpm --filter @zamedu/api test` — **6 test files, 21/21 integration & RLS tests passed**:
  - `test/phase5-portals-notifications.spec.ts` (3/3 passed — strict guardian-to-student enforcement & audit log on unauthorized access + PDF downloads, Teacher Portal allocations/rosters/timetables & Student Portal self-only enforcement, multi-channel notification adapters + announcement fan-out + Phase 5 PostgreSQL RLS under `zamedu_app`)
  - `test/phase4-finance.spec.ts` (4/4 passed)
  - `test/phase3-academic-operations.spec.ts` (4/4 passed)
  - `test/phase2-students-academics.spec.ts` (4/4 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)
  - `test/tenant-isolation.spec.ts` (3/3 passed)

---

## Milestone 6 — Phase 6: Shared React Native Mobile App, Push Tokens & Offline SQLite Sync (Completed)

**Date:** 2026-12-18  
**Status:** Complete & Verified (All builds, typechecks, migrations, RLS policies, 24/24 API integration tests, and 3/3 mobile offline sync tests passing)

### Features Implemented
1. **Backend Mobile Synchronisation Module (`MobileSyncModule` — `/api/v1/mobile-sync/*`)**
   - **Push Device Token Registry:** `POST /mobile-sync/push-tokens`, `GET /mobile-sync/push-tokens`, and `DELETE /mobile-sync/push-tokens/:deviceId` storing per-tenant, per-user Expo/FCM tokens (`MobileDeviceToken`) and integrating with `NotificationsService` (`PUSH` channel records active `registeredDeviceCount` metadata).
   - **Role-Scoped Offline Bootstrap Pull:** `GET /mobile-sync/bootstrap` serves a verified offline read snapshot scoped by the user's persona (`PARENT` strictly guardian-verified, `TEACHER` with allocated classes/students/timetables + attendance `updatedAt` timestamps, `STUDENT` self-only, `STAFF`), updating `MobileSyncCheckpoint`.
   - **Idempotent Queued Sync & Optimistic Conflict Detection:** `POST /mobile-sync/push` enforces database-unique `(tenant_id, client_mutation_id)` idempotency (`APPLIED` vs `DUPLICATE_IGNORED`), detects stale offline attendance edits against server `updatedAt` or active correction workflows (`CONFLICT` + `conflictSnapshot` without overwriting authoritative server records), and enforces RBAC (`attendance.manage`).
   - **Strict Offline Security Policy Guardrails:** Explicitly rejects prohibited offline mutations (`PAYMENT_SETTLEMENT`, `PAYMENT_CREATE`, `PAYMENT_ALLOCATE`, `REFUND_APPROVE`, `ASSESSMENT_PUBLISH`, `PUBLISH_MARKS`, `REPORT_CARD_PUBLISH`) with `REJECTED_POLICY` and records `SECURITY.MOBILE_OFFLINE_POLICY_VIOLATION` in `AuditLog`.
2. **Shared React Native (Expo Router) Mobile Application (`apps/mobile/`)**
   - Full Expo SDK 53 + Expo Router 5 + React Native + TypeScript + TanStack Query + `expo-sqlite` + `expo-secure-store` + `expo-notifications` application supporting **Parent**, **Student**, **Teacher**, and **Staff** personas.
   - **SQLite Offline Storage & Sync Engine (`src/db/sqlite-store.ts`, `src/db/sync-engine.ts`):** Tenant-scoped offline read cache (`kv_cache`), durable mutation queue (`sync_outbox`), conflict review table (`sync_conflicts`), client-side idempotency keys, and client-side policy guard blocking offline settlements/mark publication before queueing.
   - **Role-Based Screens (`app/`):** Secure Login + MFA (`login.tsx`), Role-Adaptive Home (`(tabs)/home.tsx`), Offline Timetable (`(tabs)/timetable.tsx`), Offline-Capable Teacher Attendance Register & Parent/Student Attendance View (`(tabs)/attendance.tsx`), Results, Report Card PDFs & Parent Fee Balances/Receipts (`(tabs)/academics.tsx`), Announcements & Offline Mark-Read Inbox (`(tabs)/notices.tsx`), and Sync Queue / Conflict Inspector / Push Status / Multi-Institution Switcher (`(tabs)/sync.tsx`).
3. **Database Migrations & PostgreSQL RLS**
   - `20261218074732_phase6_mobile_sync` — Created `mobile_device_tokens`, `mobile_sync_mutations`, and `mobile_sync_checkpoints` tables with composite tenant foreign keys and unique idempotency index `(tenant_id, client_mutation_id)`.
   - `20261218075000_enable_phase6_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` across all 3 Phase 6 tables under `zamedu_app`.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all packages and apps (`api`, `web`, `mobile`, `worker`, `packages/*`).
- `corepack pnpm --filter @zamedu/mobile test` — **1 test file, 3/3 mobile offline sync unit tests passed** (`test/offline-sync.spec.ts` — tenant-scoped offline cache isolation, client policy rejection of offline settlements/mark publication, idempotent flush + conflict capture & server resolution).
- `corepack pnpm --filter @zamedu/api test` — **7 test files, 24/24 integration & RLS tests passed**:
  - `test/phase6-mobile-sync.spec.ts` (3/3 passed — push token lifecycle + PUSH device metadata + role-scoped bootstrap, idempotent replay + stale-snapshot conflict detection + policy violation audit logging + RBAC permission enforcement, and Phase 6 PostgreSQL RLS under `zamedu_app`)
  - `test/phase5-portals-notifications.spec.ts` (3/3 passed)
  - `test/phase4-finance.spec.ts` (4/4 passed)
  - `test/phase3-academic-operations.spec.ts` (4/4 passed)
  - `test/phase2-students-academics.spec.ts` (4/4 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)
  - `test/tenant-isolation.spec.ts` (3/3 passed)

---

## Milestone 7 — Phase 7: SaaS Subscriptions, Usage Limits, Webhooks, Deployment, Monitoring, Backups & Scale Testing (Completed)

**Date:** 2026-12-18  
**Status:** Complete & Verified (All 7 Phases Delivered — All builds, typechecks, 14 migrations, RLS policies, 28/28 API integration/RLS/scale tests, and 3/3 mobile offline sync tests passing)

### Features Implemented
1. **SaaS Subscriptions & Hard Usage-Limit Enforcement (`SubscriptionsModule` + `/saas-billing`)**
   - Plan catalog (`GET /subscriptions/plans`), tenant subscriptions ledger (`GET /subscriptions`), real-time quota telemetry (`GET /subscriptions/usage` tracking Institutions, Campuses, and Active Students vs plan limits), and audited plan upgrades (`POST /subscriptions/assign`).
   - Hard server-side quota enforcement (`SubscriptionsService.assertWithinQuota`) wired into `StudentsService.create` blocking excess learner creation (`403 Forbidden`) once a tenant reaches its plan's `maxStudents` cap.
2. **External Integrations & Cryptographically Verified Payment Webhooks (`IntegrationsModule` + `/saas-billing`)**
   - Per-tenant/institution connector registry (`GET/POST /integrations`) for MTN Mobile Money, Airtel Money, Africa's Talking SMS, SendGrid/SMTP Email, and Cloudflare R2/S3, encrypting webhook secrets at rest with AES-256-GCM.
   - Public webhook receiver (`POST /integrations/webhooks/payments/:provider`) verifying `x-zamedu-signature` via timing-safe **HMAC-SHA256**, deduplicating replays via unique `(provider, external_event_id)`, rejecting forged signatures with `401 Unauthorized` + `SECURITY.INVALID_WEBHOOK_SIGNATURE` audit logs, and atomically settling verified payments.
3. **Tenant-Scoped Document Management (`DocumentsModule` + `/saas-billing`)**
   - Strict MIME allow-list (PDF, PNG, JPEG, WEBP, CSV, DOCX, XLSX), 10 MB size ceiling, path-traversal filename sanitisation, SHA-256 integrity hashing, and tenant-prefixed R2/S3 object keys.
4. **Production Deployment, CI/CD, Observability & Backups**
   - Enhanced `/api/v1/health/ready` and Prometheus `/api/v1/health/metrics` endpoints + `infrastructure/monitoring/prometheus.yml` & `alert-rules.yml`.
   - Hardened multi-stage production Dockerfiles (`Dockerfile.api`, `Dockerfile.web`, `Dockerfile.worker`, `nginx.conf`, `docker-compose.prod.yml`).
   - GitHub Actions CI (`.github/workflows/ci.yml` running full builds, PostgreSQL 16 RLS tests, mobile sync tests & `pnpm audit`) and Container Release CD (`.github/workflows/deploy.yml`).
   - Automated compressed PostgreSQL backup & verified restore scripts (`infrastructure/database/backup.sh`, `restore.sh`) and full `docs/DEPLOYMENT_AND_PILOT_RUNBOOK.md`.
5. **Database Migrations & PostgreSQL RLS**
   - `20261218082140_phase7_saas_integrations_documents` — Created `integration_configs`, `payment_webhook_events`, and `documents`.
   - `20261218082500_enable_phase7_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` across all 3 Phase 7 tables under `zamedu_app`.

### Verification Results
- `corepack pnpm -r typecheck && corepack pnpm -r build` — Passed across all workspaces (`api`, `web`, `mobile`, `worker`, `packages/*`).
- `corepack pnpm --filter @zamedu/mobile test` — **1/1 test file, 3/3 mobile offline sync tests passed**.
- `corepack pnpm --filter @zamedu/api test` — **8/8 test files, 28/28 integration, security, RLS & scale tests passed**:
  - `test/phase7-saas-integrations-scale.spec.ts` (**4/4 passed** — SaaS student quota enforcement + upgrade unlock, HMAC-SHA256 webhook verification + forged signature rejection + idempotency, document security + readiness/Prometheus metrics + Phase 7 RLS, and **1,200-student realistic scale benchmark under full RLS in < 150ms**)
  - `test/phase6-mobile-sync.spec.ts` (3/3 passed)
  - `test/phase5-portals-notifications.spec.ts` (3/3 passed)
  - `test/phase4-finance.spec.ts` (4/4 passed)
  - `test/phase3-academic-operations.spec.ts` (4/4 passed)
  - `test/phase2-students-academics.spec.ts` (4/4 passed)
  - `test/auth-rbac.spec.ts` (3/3 passed)
  - `test/tenant-isolation.spec.ts` (3/3 passed)

---

## Delivery Status
All 7 planned phases of the **ZAMEDU Multi-Tenant School & Education Management SaaS Platform** have been implemented, verified, and documented.


---

## Milestone 8 — Student Admissions, Registration & Academic Enrolment Workflow (Completed)

**Date:** 2026-12-26  
**Status:** Complete & Verified (3-lifecycle separation, versioned forms & policies, concurrency-safe student numbering, returning students, tertiary semester & course registration, transfers, hardened private document storage + signed URLs, mobile offline draft sync guardrails, 17 total migrations with forced PostgreSQL RLS, 30/30 API tests + 3/3 mobile tests passing)

### Features Implemented
1. **Strict 3-Lifecycle Separation & Validated State Machines (`workflow-transitions.ts`)**
   - Separate lifecycles for **Admissions** (`DRAFT` → `SUBMITTED` → `UNDER_REVIEW` / `DOCUMENTS_PENDING` / `ASSESSMENT_PENDING` → `APPROVED` → `OFFER_ISSUED` → `OFFER_ACCEPTED` / `OFFER_DECLINED` / `DEFERRED` / `WITHDRAWN` / `REJECTED`), **Student Registration** (`NOT_STARTED` → `REGISTRATION_PENDING` → `DOCUMENT_VERIFICATION_PENDING` / `PAYMENT_PENDING` → `AWAITING_APPROVAL` → `REGISTERED` / `CANCELLED`), and **Academic Enrolment** (`PENDING` → `ACTIVE` → `SUSPENDED` / `DEFERRED` / `PROMOTED` / `TRANSFERRED` / `COMPLETED` / `WITHDRAWN`).
   - Immutable audit trail in `lifecycle_status_history`. Accepting an offer initiates `StudentRegistration` without creating an active `Enrollment`; approving a tertiary registration issues a permanent student number without auto-enrolling semesters.
2. **Database Migrations & Forced PostgreSQL RLS (17 total migrations)**
   - `20261226102000_admissions_registration_workflow` — Extended `Student`, `StudentGuardian`, `AdmissionApplication`, `Enrollment` (with partial unique indexes supporting both annual and term/semester enrolments), and `Document`; added 14 new tables (`admission_form_versions`, `admission_requirements`, `admission_reviews`, `admission_offers`, `registration_configurations`, `registration_requirement_items`, `student_registrations`, `student_registration_documents`, `student_registration_approvals`, `student_number_sequences`, `student_transfer_records`, `course_offerings`, `student_course_registrations`, `lifecycle_status_history`).
   - `20261226102100_enable_admissions_registration_rls` — `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 14 new tables under `zamedu_app`.
3. **RBAC Permissions & `ADMISSIONS_OFFICER` Role**
   - Added 16 granular permissions (`admissions.application.*`, `students.registration.*`, `students.enrolment.*`, `students.documents.view`, `students.medical.view`, `students.numbering.configure`), `ADMISSIONS_OFFICER` system role, and `@RequireAnyPermission` decorator preserving full backward compatibility.
4. **Concurrency-Safe Student Numbering & Documents Security**
   - Replaced `count + 1` loops with atomic PostgreSQL row-level upsert on `student_number_sequences` supporting `{INST}`, `{CAMPUS}`, `{YEAR}`, `{SEQ:N}` templates.
   - Added `@RequirePermissions(PERMISSIONS.DOCUMENTS_MANAGE)` to `GET /documents`, private local storage persistence (`.private-storage/`), and short-lived HMAC-SHA256 signed download URLs (`GET /documents/:id/signed-url` & `GET /documents/download/:token`).
   - Fixed 3 pre-existing issues: `apps/api/package.json:8` (`dist/src/main.js`), `infrastructure/docker/Dockerfile.worker:23` (`dist/main.js`), `StudentsService.importCsv` quota check passing actual row count, and added `Idempotency-Key` to CORS `allowedHeaders`.
5. **Education-Level Workflows, Returning Students, Tertiary Courses, Transfers & Reports**
   - Extended `AdmissionsModule` with versioned form builder, public rate-limited application submission (`POST /admissions/public/:institutionSlug`), reviews/interviews/assessments, formal offer letters with branded PDF export, and legacy `/convert` compatibility bridge.
   - Added `RegistrationsModule` covering registration configs, numbering preview, returning-student re-registration, fee assessment (`Invoice`) & configurable `PaymentPolicyMode` (`NOT_REQUIRED`, `FULL_REQUIRED`, `PARTIAL_ALLOWED`, `MINIMUM_DEPOSIT`, `OVERRIDE_ALLOWED`), printable registration PDF, annual/semester enrolment console, course offerings & registrations/drops, student transfer workflow, and JSON/CSV reports.
6. **Frontend & Mobile**
   - Upgraded `AdmissionsPage` with 4-step level-aware Application Wizard, 13-status filter, review/decision/offer modal.
   - Added lazy-loaded pages: `RegistrationsPage`, `EnrolmentConsolePage`, `TransfersPage`, `AdmissionsReportsPage`, and `RegistrationConfigPage` wired into RBAC navigation (`navigation-access.ts` & `App.tsx`).
   - Added `apps/mobile/app/registration-status.tsx` + `queueRegistrationDraft` with strict offline policy guardrails (`REGISTRATION_DRAFT_UPSERT` / `REGISTRATION_DOCUMENT_DRAFT` allowed; `REGISTRATION_APPROVE`, `ADMISSION_APPROVE`, and `STUDENT_NUMBER_GENERATE` explicitly blocked client- and server-side).

### Verification Results
- `corepack pnpm --filter @zamedu/api exec prisma validate` — Valid schema.
- `corepack pnpm --filter @zamedu/api exec prisma migrate deploy` — 17 migrations applied cleanly.
- `corepack pnpm -r typecheck` — Passed across all 9 workspaces (`types`, `utils`, `ui`, `validation`, `api-client`, `worker`, `mobile`, `api`, `web`).
- `corepack pnpm --filter @zamedu/web build` — Built cleanly in `2.46s` with lazy code-split chunks.
- `corepack pnpm --filter @zamedu/mobile test` — **1/1 file, 3/3 passed**.
- `corepack pnpm --filter @zamedu/api test` (regression) — **8/8 existing files, 28/28 passed**.
- `corepack pnpm --filter @zamedu/api exec vitest run test/admissions-registration-workflow.spec.ts` — **1/1 file, 2/2 passed** (total **9/9 API test files, 30/30 passed**).

### Known Limitations & Follow-Up Work
- Parent & Student Portal UI tabs for self-service application tracking, offer acceptance, and student semester/course registration are API-ready and queued for a UI polish pass.
- S3/Cloudflare R2 streaming adapter writes to local `.private-storage/` in development; production deployment requires wiring the AWS SDK v3 / R2 client behind the same adapter interface.
- Full multi-tenant public school microsites (`apps/sites/`) remain a separate milestone; the rate-limited public submission endpoint `POST /admissions/public/:institutionSlug` is live.
- Existing Lubono College demo note (`31/01/37`) left unchanged pending user confirmation of `2027-01-31`.


---

## Milestone 9 — Role-Based Portals, Dashboards, Context Switching & Delegated Roles (Completed)

**Date:** 2026-12-26  
**Status:** Complete & Verified (All 5 portals, server-verified context switching, delegated `SCHOOL_NURSE` & `RECEPTIONIST` roles, unlimited parent quota tracking, education-level-aware navigation, 34/34 API tests + 3/3 mobile tests passing)

### Features Implemented
1. **Server-Verified Context Switching (`POST /api/v1/auth/switch-context`)**
   - Validates active user membership, institution ownership, and optional campus ownership directly in PostgreSQL before returning verified roles & permissions.
   - Records `AUTH.CONTEXT_SWITCHED` on valid switches and commits `SECURITY.UNAUTHORIZED_CONTEXT_SWITCH_BLOCKED` (`tenantId: null` to avoid FK errors on unknown tenant IDs) before throwing `403 Forbidden`.
   - Frontend `AppShell` switcher keys by **`membership.id`** (supports multiple roles inside the same tenant as well as multiple institutions), calls `switchContext`, clears TanStack Query cache to prevent stale cross-tenant flashes, and navigates to the new role's landing route.
2. **Enriched Portal Dashboards**
   - **Super Admin Overview (`GET /api/v1/tenants/platform/overview` + `DashboardPage`):** Added `totalStudents`, `suspendedInstitutions`, `activeSubscriptions`, `expiringSubscriptions`, and `monthlyRecurringRevenue`.
   - **Tenant Owner / Institution Dashboard (`GET /api/v1/tenants/dashboard/institution` + `DashboardPage`):** Live tenant-scoped KPIs (active students, active staff, campuses, pending/approved admissions, attendance rate, fee collected vs outstanding balance) plus Subscription Quota bar highlighting **Parent Accounts: UNLIMITED**.
3. **Delegated Roles & Unlimited Parent Quota**
   - Added `SCHOOL_NURSE` (authorised medical & welfare access; blocked from finance/admin) and `RECEPTIONIST` (basic student/guardian directory; medical fields redacted; blocked from finance/documents).
   - Updated `SubscriptionsService.getTenantUsageQuota` to exclude `PARENT`, `GUARDIAN`, and `STUDENT` from `staffUsers.used` and explicitly return `parentAccounts: { limit: 'UNLIMITED' }`.
4. **Education-Level-Aware Navigation & Portal Badges (`portal-navigation.ts`)**
   - Added centralized `resolveActivePortal`, `isTertiaryInstitutionType`, and `isEceInstitutionType` helpers.
   - Adapted sidebar labels (`/enrolments` → `Semester & Courses` for tertiary vs `Academic Enrolment` for schools), portal badges in `AppShell`, and `StudentPortalPage` tertiary badge/text.
   - Added full architecture documentation in `docs/RBAC_AND_PORTALS.md`.

### Verification Results
- `corepack pnpm -r typecheck` — Passed across all 9 workspaces.
- `corepack pnpm --filter @zamedu/web build` — Passed (`3.43s`, lazy-loaded route chunks intact).
- `corepack pnpm --filter @zamedu/api db:seed` — Passed (`SCHOOL_NURSE` & `RECEPTIONIST` upserted).
- `corepack pnpm --filter @zamedu/api test` — **9/10 passed in initial run (`32/34`)**, surfacing 2 bugs fixed immediately (`Institution` query field + unknown-tenant audit FK). Re-ran `test/rbac-portals-context.spec.ts` → **4/4 passed** (total **10/10 API test files, 34/34 tests passing**).
