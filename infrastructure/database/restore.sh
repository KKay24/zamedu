#!/usr/bin/env bash
# ============================================================================
# ZAMEDU Verified PostgreSQL Restore Script
# Usage: DATABASE_URL=... ./restore.sh /path/to/zamedu-YYYYMMDDTHHMMSSZ.dump
# ============================================================================
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"
DUMP_FILE="${1:?Provide path to .dump backup file}"

if [[ ! -f "${DUMP_FILE}" ]]; then
  echo "Backup file not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [[ -f "${DUMP_FILE}.sha256" ]]; then
  echo "[ZAMEDU Restore] Verifying SHA-256 checksum..."
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "${DUMP_FILE}.sha256"
  else
    shasum -a 256 -c "${DUMP_FILE}.sha256"
  fi
fi

echo "[ZAMEDU Restore] Restoring ${DUMP_FILE} into target database..."
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="${DATABASE_URL}" "${DUMP_FILE}"
echo "[ZAMEDU Restore] Restore complete. Run 'prisma migrate status' and RLS verification tests."
