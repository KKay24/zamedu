# ADR-006: ZAMEDU E-Library Architecture

## Status
Accepted (Implemented — December 2026)

## Context
ZAMEDU needs an institution-owned digital library supporting ECE, Primary, Secondary, and Tertiary education levels across multiple subscribing tenants without introducing microservices or duplicating authentication, RBAC, or storage patterns.

## Decision
1. **Modular Monolith:** Implemented as `apps/api/src/modules/library/` reusing `PrismaService`, `AuditLogsService`, and the global `Throttler → JWT → TenantContext → Permissions` guard pipeline.
2. **Database & Isolation:** Added 21 normalized tenant-scoped PostgreSQL tables with composite foreign keys and **forced Row-Level Security** (`app.current_tenant_id`). Raw media binaries are never stored in PostgreSQL.
3. **Storage & Media Security:** Introduced `LibraryStorageAdapter` and `MalwareScannerAdapter` using `.private-storage/library/` in local dev (with a clean interface for Cloudflare R2/S3 in production), magic-byte validation, quarantine isolation, SHA-256 checksums, short-lived HMAC-SHA256 signed URLs, and HTTP `Range` (`206`) streaming for audiobooks and educational videos.
4. **Permissions-First Access Control:** Added 18 granular `library.*` permissions without hardcoding role names in authorization checks.
5. **No Fake DRM Claims:** Access control relies on server-side verification, short-lived signed URLs, copyright suspension, and licence expiry rather than unprovable client-side DRM.

## Consequences
- Strong multi-tenant isolation enforced at both application and PostgreSQL RLS layers.
- Zero unnecessary external dependencies added for local/CI operation.
- Production deployments with multi-node API containers should wire the R2/S3 adapter and ClamAV daemon behind the existing interfaces.
