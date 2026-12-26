# ZAMEDU Production Deployment, Operations & Pilot Runbook

## 1. Production Architecture Overview
- **Edge & DNS:** Cloudflare Proxy (TLS 1.3 Strict, WAF, Rate Limiting, DDoS Protection).
- **Web Application (`apps/web`):** Static Vite SPA served via Nginx reverse proxy (`infrastructure/docker/Dockerfile.web`).
- **API Modular Monolith (`apps/api`):** NestJS REST API (`infrastructure/docker/Dockerfile.api`) connecting to PostgreSQL 16 under the **non-privileged RLS role `zamedu_app` (`NOSUPERUSER NOBYPASSRLS`)**.
- **Background Worker (`apps/worker`):** BullMQ job processor backed by Redis 7 (`infrastructure/docker/Dockerfile.worker`).
- **Object Storage:** Cloudflare R2 or AWS S3 (`tenants/<tenantId>/<institutionId>/...` key prefixing).
- **Observability:** `/api/v1/health`, `/api/v1/health/ready`, and Prometheus `/api/v1/health/metrics` scraped by `infrastructure/monitoring/prometheus.yml`.

## 2. Production Deployment Steps
1. Provision PostgreSQL 16 and Redis 7 (managed cloud database recommended for HA).
2. Create the restricted runtime database role `zamedu_app` using `infrastructure/database/init.sql` with a strong production password (`NOSUPERUSER NOBYPASSRLS`).
3. Configure production secrets in your vault / orchestrator (NEVER commit `.env`):
   - `DATABASE_URL` (`zamedu_admin` — used ONLY by migration jobs & backups)
   - `DATABASE_APP_URL` (`zamedu_app` — used by the running API container)
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (64+ random bytes)
   - `MFA_ENCRYPTION_KEY` (64 hex chars / 32 bytes for AES-256-GCM)
   - `PAYMENT_WEBHOOK_SECRET` (fallback HMAC-SHA256 signing secret)
   - `ZAMEDU_ALLOW_DEMO_SEED=false` (MUST be `false` in production)
4. Run database migrations before starting new containers:
   ```bash
   corepack pnpm --filter @zamedu/api db:migrate:deploy
   ```
5. Launch the production stack:
   ```bash
   docker compose -f infrastructure/docker/docker-compose.prod.yml up -d --build
   ```
6. Verify liveness & readiness:
   - `GET https://app.zamedu.zm/api/v1/health/ready` → `{"status":"ready"}`
   - `GET https://app.zamedu.zm/api/v1/health/metrics` → Prometheus metrics

## 3. Automated Backups & Disaster Recovery
- Schedule `infrastructure/database/backup.sh` via cron/systemd every 6 hours with `BACKUP_S3_BUCKET` pointed to an encrypted Cloudflare R2 / S3 bucket with Object Lock enabled.
- Test full disaster recovery quarterly using `infrastructure/database/restore.sh` into a staging database, followed by `corepack pnpm --filter @zamedu/api test:isolation`.

## 4. Zambia Data Protection Act (No. 3 of 2021) & Security Checklist
- [x] Student personal and medical records protected by granular RBAC (`student.medical.read`) and PostgreSQL RLS.
- [x] Argon2id password hashing, refresh-token rotation with replay family revocation, account lockout, and TOTP MFA for privileged accounts.
- [x] Immutable financial audit trail: electronic payments never settle from client references; inbound webhooks require timing-safe HMAC-SHA256 verification.
- [x] Mobile offline sync strictly prohibits offline payment settlements and automatic publication of marks.

## 5. School Pilot Onboarding Checklist (Zambia Launch)
1. Provision subscribing organisation & school via the **5-Step Institution Onboarding Wizard** (`/onboarding`).
2. Assign SaaS Subscription Plan (`STARTER`, `GROWTH`, or `ENTERPRISE`) in `/saas-billing` and verify student/campus quotas.
3. Configure MTN Mobile Money / Airtel Money webhook secret and Africa's Talking SMS connector in `/saas-billing`.
4. Configure Academic Year, Terms, Education/Grade Levels, Classes, Streams, Subjects, and Grading Scale.
5. Bulk-import students via CSV (`/students`), link Guardians, and issue Term 1 fee invoices (`/finance`).
6. Invite Teachers, Parents, and Students and distribute the ZAMEDU Expo Mobile App (`apps/mobile`).
