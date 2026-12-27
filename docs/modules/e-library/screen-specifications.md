# E-Library — Screen Specifications

Implemented inside `apps/web/src/pages/library/`:

- **`LibraryPage.tsx` (`/library`)** — Unified responsive RBAC-aware workspace with role-filtered tabs:
  - *Overview* (KPI cards, Continue Reading, Featured & Recently Added)
  - *Browse & Search* (search, type, format, subject, category pill filters)
  - *My Bookshelf* (reading history/progress, bookmarks, active loans & renewals/returns, download log)
  - *Collections & Lists* (librarian curated collections + teacher reading lists & class assignment)
  - *Children's Library* (parent-only view of linked children's reading progress)
  - *Add Resource* (metadata, academic links, conditional past paper fields, copyright/licence fields, file upload with scan feedback, save draft / submit)
  - *Approvals & Copyright* (pending approval queue + copyright complaints & resolution)
  - *Circulation* (digital loans & reservations management table)
  - *Analytics* (total resources, 30d active readers, views/downloads, quarantined files, Recharts format bar chart)
  - *Settings* (enable library, borrowing toggle, parent access, teacher uploads, approval requirement, loan rules)
- **`LibraryReaderModal.tsx`** — Embedded PDF iframe reader, HTML5 audio/video byte-range players, EPUB/document signed-stream launcher, progress editor, bookmarks CRUD, borrow/return/reserve controls, authorised download button, and copyright complaint form.
