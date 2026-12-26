# ZAMEDU — Role-Based Portals, Dashboards, Navigation & Screen Permissions

## 1. Gap Analysis Summary (Baseline vs Implemented)

| Area | Before | Implemented |
| --- | --- | --- |
| **Multi-Role Context Switching** | Frontend-only `setActiveTenant(tenantId, null)` dropping `institutionId` and unable to distinguish multiple roles in the same tenant | Added `POST /api/v1/auth/switch-context` verifying membership/institution/campus in PostgreSQL + auditing `AUTH.CONTEXT_SWITCHED` / `SECURITY.UNAUTHORIZED_CONTEXT_SWITCH_BLOCKED`. `AppShell` keys by `membership.id` and clears React Query cache on switch. |
| **Super Admin Dashboard** | Missing total students, subscription counts, expiring renewals, MRR, suspended institutions | Enriched `GET /api/v1/tenants/platform/overview` & `DashboardPage` KPIs. |
| **Tenant Owner Dashboard** | Thin card grid of institutions only | Added `GET /api/v1/tenants/dashboard/institution` + full KPI strip (active students, pending/approved admissions, attendance rate, fee collected vs outstanding balance, subscription quota meter with **Parent Accounts: UNLIMITED**). |
| **Delegated Roles** | Missing `SCHOOL_NURSE` and `RECEPTIONIST` | Added both system roles in `packages/types` and `apps/api/prisma/seed.ts` with least-privilege permissions verified by integration tests. |
| **Unlimited Parent Quota Rule** | `GET /api/v1/subscriptions/usage` only tracked institutions, campuses, students | Excludes `PARENT`, `GUARDIAN`, and `STUDENT` from `staffUsersUsed` and explicitly reports `parentAccounts: { limit: 'UNLIMITED' }`. |
| **Education-Level-Aware Navigation** | Static sidebar labels & student portal text | Added `apps/web/src/config/navigation/portal-navigation.ts` (`resolveActivePortal`, `isTertiaryInstitutionType`, `isEceInstitutionType`) adapting sidebar labels and Student Portal tertiary badges/features dynamically. |

## 2. Five Portal Experiences

1. **Super Admin Portal** (`SUPER_ADMIN`) — Platform overview, subscribing organisations, institutions & campuses, onboarding, RBAC roles, audit logs, SaaS billing/plans/integrations.
   - *Privacy Note:* Platform-level roles should not browse individual medical/academic/financial records routinely; use audited support escalation for troubleshooting.
2. **Tenant Owner / Institution Console** (`TENANT_OWNER`) — Institution KPIs, admissions, registrations, enrolment & courses, transfers, students/next-of-kin, academics, attendance, exams, report cards, finance, communications, SaaS usage & config.
3. **Parent Portal** (`PARENT`) — Mobile-first guardian-verified workspace for linked children only, attendance, published results, PDF report cards, fee balances/receipts, messaging, unlimited account tier.
4. **Teacher Portal** (`TEACHER`) — Assigned classes/subjects, weekly timetable, attendance taking, assessments/marking, announcements.
5. **Student Portal** (`STUDENT`) — Self-only timetable, attendance, published results, PDF report cards, announcements, plus tertiary-only course & semester registration awareness.

## 3. System Roles (22 Total)

- **Platform:** `SUPER_ADMIN`, `PLATFORM_SUPPORT_ADMIN`, `PLATFORM_FINANCE_ADMIN`
- **Institution:** `INSTITUTION_OWNER`, `SCHOOL_ADMIN`, `HEADTEACHER`, `DEPUTY_HEADTEACHER`, `ADMISSIONS_OFFICER`, `REGISTRAR`, `BURSAR`, `ACCOUNTANT`, `TEACHER`, `LECTURER`, `DEPARTMENT_HEAD`, `LIBRARIAN`, `SCHOOL_NURSE`, `RECEPTIONIST`, `TRANSPORT_MANAGER`, `HOSTEL_MANAGER`
- **External:** `PARENT`, `GUARDIAN`, `STUDENT`
