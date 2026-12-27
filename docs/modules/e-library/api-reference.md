# E-Library — API Reference (`/api/v1/library`)

All endpoints enforce JWT auth, verified tenant/institution context, and RBAC permissions (except `GET /media/:token`, which verifies a short-lived HMAC-SHA256 signature and re-checks resource status/licence inside PostgreSQL RLS).

- `GET /dashboard` — Overview stats, featured, recent, continue reading, collections
- `GET /settings` | `PUT /settings` — Institution library config & borrowing policies
- `GET /taxonomy` | `POST /categories` | `POST /authors` | `POST /publishers`
- `GET /resources` | `GET /resources/:id` | `POST /resources` | `PATCH /resources/:id`
- `POST /resources/:id/{submit,approve,reject,publish,archive,suspend}`
- `POST /resources/:id/files/presign` | `POST /resources/:id/files`
- `GET /resources/:id/files/:fileId/{stream-url,download-url}`
- `GET /media/:token` — Private signed stream/download with HTTP `Range` (`206 Partial Content`)
- `PUT /resources/:id/licence` | `POST /resources/:id/complaints` | `GET /complaints` | `PATCH /complaints/:complaintId`
- `PUT /resources/:id/progress` | `POST /resources/:id/bookmarks` | `DELETE /bookmarks/:bookmarkId` | `GET /bookshelf`
- `POST /resources/:id/borrow` | `POST /loans/:loanId/{renew,return}` | `POST /resources/:id/reserve` | `GET /circulation`
- `GET /collections` | `POST /collections`
- `GET /reading-lists` | `POST /reading-lists` | `POST /reading-lists/:listId/{items,assign}`
- `GET /children-overview` — Parent view of linked children's reading progress
- `GET /analytics` — Storage, active readers, views/downloads, expiring licences, quarantined files

Full interactive OpenAPI schemas are exposed automatically at `/api/docs`.
