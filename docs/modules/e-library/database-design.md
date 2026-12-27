# E-Library — Database Design

Migration: `20261227193000_e_library_module` + forced RLS `20261227193100_enable_e_library_rls`.

21 tenant-scoped PostgreSQL tables (all with UUID PKs, composite FKs `[tenant_id, institution_id]` / `[tenant_id, id]`, and `FORCE ROW LEVEL SECURITY`):

- `libraries`, `library_authors`, `library_publishers`, `library_categories`
- `library_resources`, `library_resource_files`, `library_resource_categories`, `library_resource_tags`, `library_resource_audiences`
- `library_resource_licences`, `library_copyright_complaints`
- `library_digital_loans`, `library_reservations`
- `library_reading_progress`, `library_bookmarks`
- `library_collections`, `library_collection_resources`
- `library_reading_lists`, `library_reading_list_resources`, `library_reading_list_assignments`
- `library_resource_access_logs`

Raw file binaries are never stored in PostgreSQL; only metadata, SHA-256 checksums, scan status, and private storage keys.
