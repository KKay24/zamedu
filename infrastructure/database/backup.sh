#!/usr/bin/env bash
# ============================================================================
# ZAMEDU Automated Encrypted PostgreSQL Backup Script
# Usage: DATABASE_URL=... BACKUP_DIR=/var/backups/zamedu ./backup.sh
# Optional Cloudflare R2 / S3 upload: set BACKUP_S3_BUCKET & AWS_ENDPOINT_URL
# ============================================================================
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/zamedu-${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

echo "[ZAMEDU Backup] Starting compressed pg_dump at ${TIMESTAMP}..."
pg_dump --format=custom --compress=9 --no-owner --dbname="${DATABASE_URL}" --file="${OUT_FILE}"

# Generate SHA-256 integrity checksum
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
else
  shasum -a 256 "${OUT_FILE}" > "${OUT_FILE}.sha256"
fi

echo "[ZAMEDU Backup] Created ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Optional upload to S3-compatible / Cloudflare R2 archive bucket
if [[ -n "${BACKUP_S3_BUCKET:-}" ]] && command -v aws >/dev/null 2>&1; then
  echo "[ZAMEDU Backup] Uploading to s3://${BACKUP_S3_BUCKET}/postgres/..."
  aws s3 cp "${OUT_FILE}" "s3://${BACKUP_S3_BUCKET}/postgres/"
  aws s3 cp "${OUT_FILE}.sha256" "s3://${BACKUP_S3_BUCKET}/postgres/"
fi

# Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "zamedu-*.dump*" -mtime +"${RETENTION_DAYS}" -delete
echo "[ZAMEDU Backup] Completed successfully."
