# E-Library — Copyright & Licensing

Every resource supports a dedicated `ResourceLicence` record storing:
- `copyrightOwner`, `licenceType`, `source`, `permissionReference`, `attribution`
- `allowOnlineRead`, `allowDownload`, `maxConcurrentReaders`, `startsAt`, `expiresAt`, `isActive`

Enforcement points (server-side):
1. Readers cannot list, view, stream, or download resources whose licence is inactive, not yet started, or expired.
2. Downloading requires **both** `resource.allowDownload = true` AND `licence.allowDownload = true` AND `library.resource.download` permission.
3. Filing a copyright complaint supports immediate suspension (`copyrightSuspended = true`, `status = SUSPENDED`), immediately blocking all signed stream/download tokens (even previously issued unexpired ones!).
4. Concurrent-reader limits (`maxConcurrentReaders`) are enforced atomically when borrowing.
5. **Honest DRM note:** ZAMEDU enforces server-side authorisation, short-lived signed URLs, and download gating. It does not claim client-side DRM against screenshots or screen recording.
