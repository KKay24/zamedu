# E-Library — Product Requirements

- **Ownership:** Every subscribing institution owns and manages its own isolated digital library.
- **Target Audience:** Students, Teachers/Lecturers, Parents/Guardians, Librarians, and Institution Administrators.
- **Education Levels:** ECE, Primary, Secondary, and Tertiary (links optionally to `EducationLevel`, `GradeLevel`, `ClassGroup`, `Subject`, and `Program`).
- **Past Examination Papers:** Supports `examBoard`, `examYear`, `paperNumber`, and `qualification` fields.
- **Access Methods:** Inline online reading (PDF/EPUB), byte-range media streaming (audio/video), and authorised downloads gated by resource, licence, and RBAC permission.
- **Borrowing:** Optional and toggled per institution (`borrowingEnabled`), with configurable loan days, max active loans, renewals, reservations, and concurrent-reader limits.
