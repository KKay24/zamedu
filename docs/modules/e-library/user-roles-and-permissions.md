# E-Library — User Roles & Permissions

18 granular permissions registered in `packages/types/src/index.ts` and `apps/api/prisma/seed.ts`:

- `library.access` — Open the E-Library workspace
- `library.resource.view` — Browse/search/read authorised resources
- `library.resource.upload` — Create metadata & upload files
- `library.resource.edit` — Edit metadata, tags, audiences
- `library.resource.archive` — Archive retired resources
- `library.resource.approve` — Approve/reject submitted items
- `library.resource.publish` — Publish approved items
- `library.resource.download` — Download when policy & licence allow
- `library.resource.manage_licence` — Licences, complaints, suspensions
- `library.category.manage` — Category taxonomy
- `library.collection.manage` — Curated collections
- `library.reading_list.create` — Teacher reading lists
- `library.reading_list.assign` — Assign reading lists to classes/grades/subjects/programmes
- `library.loan.manage` — Manage digital loans
- `library.reservation.manage` — Manage waiting queues
- `library.analytics.view` — Usage & engagement analytics
- `library.settings.manage` — Library configuration & borrowing policies
- `library.storage.view` — Storage quota & quarantine visibility

Default role assignments:
- **Institution Owner / School Admin / Librarian:** Full institution E-Library management.
- **Headteacher / Deputy Headteacher:** Oversight, approvals (Headteacher), analytics, downloads.
- **Department Head:** Upload, approve, reading lists, analytics.
- **Teacher / Lecturer:** Browse, upload (when permitted), download, create/assign reading lists.
- **Student:** Browse, read, stream, bookmark, track progress, borrow (when enabled), authorised download.
- **Parent / Guardian:** Browse permitted resources, view assigned lists and linked children's reading progress (no download permission by default).
