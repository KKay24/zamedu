# E-Library — Testing Strategy

Automated Vitest + Supertest integration suite: `apps/api/test/e-library.spec.ts`.

Covered scenarios:
1. Institution E-Library settings creation & toggle enforcement.
2. Librarian creates textbook + past paper metadata, uploads valid PDF, verifies magic-byte validation & SHA-256 checksum.
3. Malware scanner quarantines EICAR/executable upload and blocks signed stream/download URLs.
4. Unpublished resource access denied to students (`403`).
5. Approving & publishing makes resource visible; signed stream URL serves PDF bytes with `X-Content-Type-Options: nosniff`.
6. Download denied when `allowDownload = false` or licence prohibits downloads (`403`).
7. Expired copyright licence blocks reads and signed media access (`403`).
8. Copyright complaint suspension immediately blocks existing signed media token.
9. Borrowing disabled blocks borrowing; enabling borrowing enforces `maxActiveLoans` & `maxConcurrentReaders`, renewal, return, and reservation queue promotion.
10. Teacher creates reading list and assigns to class; student reads, saves progress, and bookmarks.
11. Cross-tenant isolation strictly blocks Institution B from viewing/streaming Institution A resources (`404` / `403`).
