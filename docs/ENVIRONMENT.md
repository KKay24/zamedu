# ZAMEDU Environment Variables & Local Setup

Copy `.env.example` to `.env` at the repository root and configure the values below.

## Environment Variables

| Variable | Description | Example / Default |
|---|---|---|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `DATABASE_URL` | PostgreSQL migration/admin connection (`zamedu_admin`) | `postgresql://zamedu_admin:...@localhost:5432/zamedu?schema=public` |
| `DATABASE_APP_URL` | Non-superuser PostgreSQL runtime connection (`zamedu_app`, RLS enforced) | `postgresql://zamedu_app:...@localhost:5432/zamedu?schema=public` |
| `REDIS_HOST` | Redis host for BullMQ worker & future caching | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `REDIS_PASSWORD` | Optional Redis password | *(empty in local dev)* |
| `API_PORT` | NestJS HTTP port | `4000` |
| `API_PREFIX` | Global REST API prefix | `api/v1` |
| `CORS_ORIGINS` | Comma-separated allowlisted web origins | `http://localhost:5173,http://localhost:3000` |
| `JWT_ACCESS_SECRET` | Secret for signing short-lived JWT access tokens (64+ chars in prod) | *(generate random)* |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | `15m` |
| `JWT_REFRESH_SECRET` | Secret reserved for refresh signing workflows | *(generate random)* |
| `JWT_REFRESH_EXPIRES_DAYS` | Refresh token expiry window in days | `30` |
| `MFA_ENCRYPTION_KEY` | 64-hex-char (32-byte) AES-256-GCM key for encrypting TOTP secrets | *(generate with `openssl rand -hex 32`)* |
| `MFA_ISSUER` | Display issuer name in authenticator apps | `ZAMEDU` |
| `S3_ENDPOINT` | S3 / Cloudflare R2 / MinIO endpoint | `http://localhost:9000` |
| `S3_REGION` | Storage region | `auto` |
| `S3_BUCKET` | Bucket for institutional logos & student documents | `zamedu-assets` |
| `S3_ACCESS_KEY_ID` | Object storage access key | `zamedu_minio` |
| `S3_SECRET_ACCESS_KEY` | Object storage secret key | *(replace in prod)* |
| `VITE_API_URL` | Frontend base API URL | `http://localhost:4000/api/v1` |
| `ZAMEDU_ALLOW_DEMO_SEED` | Must be `true` (and `NODE_ENV !== production`) to seed demo accounts | `true` |

## Local Development Seed Accounts (Dev Only)
When `ZAMEDU_ALLOW_DEMO_SEED=true` and `pnpm db:seed` is run:
- **Platform Super Admin**: `superadmin@zamedu.zm` / `ZameduAdmin#2026!`
- **Lusaka Heritage Schools Group (Tenant Owner)**: `owner@lusakaheritage.edu.zm` / `HeritageOwner#2026!`
- **Copperbelt Institute of Technology (Tenant Owner)**: `registrar@copperbelttech.edu.zm` / `Copperbelt#2026!`
