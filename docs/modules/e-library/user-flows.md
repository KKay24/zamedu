# E-Library — User Flows

1. **Librarian Upload & Publish:** Add metadata (+ past paper fields & licence) -> Attach digital file -> Magic-byte & AV scan -> Clean stored privately / suspicious quarantined -> Approve -> Publish.
2. **Teacher Reading List Assignment:** Create reading list -> Add institution resources -> Assign to class group / grade level / subject / programme -> Students & linked parents see assigned list automatically.
3. **Student Discovery & Reading:** Search/filter catalogue -> Open resource in reader modal -> Stream PDF/Audio/Video via 5-min signed URL -> Save reading progress & bookmarks -> Resume from Dashboard / Bookshelf.
4. **Optional Borrowing Flow:** When `borrowingEnabled = true`, student borrows resource -> Enforces `maxActiveLoans` & `licence.maxConcurrentReaders` -> Renews or returns -> Earliest waiting reservation automatically promoted to `AVAILABLE`.
5. **Copyright Complaint & Suspension:** Any reader submits complaint -> Librarian reviews & optionally suspends immediately -> Suspended resource blocked from reads, streams, and downloads until resolved.
