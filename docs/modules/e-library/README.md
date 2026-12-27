# ZAMEDU E-Library Module

The **ZAMEDU E-Library** is an institution-owned, multi-tenant digital library integrated natively into the ZAMEDU modular monolith (`apps/api`, `apps/web`, PostgreSQL 16 + forced Row-Level Security).

## Capabilities
- Supports all education levels: Early Childhood Education (ECE), Primary, Secondary, and Tertiary.
- Formats: PDF, EPUB, Past Examination Papers, Notes, Learning Materials, Audiobooks (MP3/M4A/OGG/WAV), Educational Videos (MP4/WEBM), DOCX, PPTX.
- Private object storage behind short-lived HMAC-SHA256 signed URLs with HTTP `Range` (`206 Partial Content`) streaming.
- Magic-byte file signature validation + pluggable malware scanning adapter (`QUARANTINED` isolation).
- Institution-configurable digital borrowing, renewals, returns, waiting-queue reservations, and concurrent-reader licence limits.
- Copyright metadata, licence expiry enforcement, attribution, copyright complaints, and resource suspension.
- Reading progress, resume reading, bookmarks, bookshelf, curated collections, teacher reading lists, and class/grade/subject/programme assignments.
- Parent view limited strictly to verified linked children via `StudentGuardian`.
- Usage analytics and storage quota tracking.

## Documentation Index
- [Product Requirements](./product-requirements.md)
- [User Roles & Permissions](./user-roles-and-permissions.md)
- [User Flows](./user-flows.md)
- [Screen Specifications](./screen-specifications.md)
- [Database Design](./database-design.md)
- [API Reference](./api-reference.md)
- [Storage Architecture](./storage-architecture.md)
- [Copyright & Licensing](./copyright-and-licensing.md)
- [Security Requirements](./security-requirements.md)
- [Testing Strategy](./testing-strategy.md)
- [Implementation Roadmap](./implementation-roadmap.md)
- [ADR-006 Architecture Decision](../../decisions/ADR-006-e-library-architecture.md)
