# E-Library — Storage Architecture

- **Adapter:** `apps/api/src/modules/library/storage/library-storage.adapter.ts`
- **Local Dev Backend:** Private disk root `.private-storage/library/` (gitignored, never publicly served) separated into `resources/` and `quarantine/`.
- **Production Adapter Path:** Swap `putObject`, `createReadStream`, and `createPresignedUploadToken` to Cloudflare R2 / S3 (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) keeping the same interface and private bucket ACLs.
- **Validation:** Extension ↔ MIME matching + magic-byte checks (`%PDF-`, ZIP/PK for EPUB/DOCX/PPTX, PNG/JPEG/WEBP) + SHA-256 checksums + per-institution `maxFileSizeBytes` and `storageQuotaBytes`.
- **Malware Scanning:** `malware-scanner.adapter.ts` checks EICAR test signatures, PE/MZ & ELF executables, shell headers, and dangerous extensions — moving suspicious uploads into `quarantine/` with `status: QUARANTINED`.
- **Signed Access:** 5-minute HMAC-SHA256 tokens (`timingSafeEqual`), `X-Content-Type-Options: nosniff`, `Cache-Control: private`, and HTTP `Range` (`206`) seeking for audio & video.
