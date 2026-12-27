# E-Library — Security Requirements

- Zero trust in client-supplied `tenantId` / `institutionId`: resolved strictly via `TenantContextGuard`.
- Every query runs inside `withTenantContext(tenantId, ...)` with **forced PostgreSQL RLS** on all 21 tables.
- Composite foreign keys prevent cross-tenant/cross-institution links across categories, authors, publishers, subjects, classes, programmes, and reading lists.
- Students cannot view `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `ARCHIVED`, or `SUSPENDED` resources.
- Parents only see reading progress for students linked through verified `StudentGuardian` records.
- Suspicious files are isolated into `quarantine/` and cannot produce signed media URLs.
- All uploads, quarantines, approvals, suspensions, licence updates, complaints, and setting changes emit immutable `AuditLog` entries.
