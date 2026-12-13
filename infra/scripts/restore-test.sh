#!/usr/bin/env bash
set -euo pipefail

# Clean restore verification script for Pariseva backups.
# Spins up an isolated ephemeral PostgreSQL 16 container, verifies checksums,
# restores the pg_dump archive, validates schema/tables, and extracts uploads.
#
# Usage:
#   ./infra/scripts/restore-test.sh [BACKUP_SNAPSHOT_DIR]
# Example:
#   ./infra/scripts/restore-test.sh /var/backups/pariseva/latest

BACKUP_DIR="${BACKUP_DIR:-/var/backups/pariseva}"
SNAPSHOT_DIR="${1:-${BACKUP_DIR}/latest}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
TEMP_PG_CONTAINER="pariseva-restore-verify-$$"
TEMP_PG_USER="pariseva_restore"
TEMP_PG_PASS="restore_verify_only"
TEMP_PG_DB="pariseva_restore_db"
TEMP_EXTRACT_DIR=""

cleanup() {
  local exit_code=$?
  if docker ps -a --format '{{.Names}}' | grep -qx "${TEMP_PG_CONTAINER}"; then
    docker rm -f "${TEMP_PG_CONTAINER}" >/dev/null 2>&1 || true
  fi
  if [[ -n "${TEMP_EXTRACT_DIR}" && -d "${TEMP_EXTRACT_DIR}" ]]; then
    rm -rf "${TEMP_EXTRACT_DIR}"
  fi
  exit "${exit_code}"
}
trap cleanup EXIT

verify_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c SHA256SUMS
  else
    shasum -a 256 -c SHA256SUMS
  fi
}

if [[ ! -d "${SNAPSHOT_DIR}" ]]; then
  echo "[restore-test] ERROR: Snapshot directory not found: ${SNAPSHOT_DIR}" >&2
  exit 1
fi

SNAPSHOT_DIR="$(cd "${SNAPSHOT_DIR}" && pwd)"
shopt -s nullglob
DB_DUMPS=("${SNAPSHOT_DIR}"/pariseva-db-*.dump)
UPLOADS_ARCHIVES=("${SNAPSHOT_DIR}"/pariseva-uploads-*.tar.gz)
shopt -u nullglob

DB_DUMP_PATH="${DB_DUMPS[0]:-}"
UPLOADS_ARCHIVE_PATH="${UPLOADS_ARCHIVES[0]:-}"

if [[ -z "${DB_DUMP_PATH}" || -z "${UPLOADS_ARCHIVE_PATH}" ]]; then
  echo "[restore-test] ERROR: Missing database dump or uploads archive in ${SNAPSHOT_DIR}" >&2
  exit 1
fi

if [[ -f "${SNAPSHOT_DIR}/SHA256SUMS" ]]; then
  echo "[restore-test] Verifying SHA-256 checksums..."
  (
    cd "${SNAPSHOT_DIR}"
    verify_sha256
  )
else
  echo "[restore-test] WARNING: SHA256SUMS not found; skipping checksum verification."
fi

echo "[restore-test] Starting ephemeral clean PostgreSQL container (${POSTGRES_IMAGE})..."
docker run -d --rm \
  --name "${TEMP_PG_CONTAINER}" \
  -e "POSTGRES_USER=${TEMP_PG_USER}" \
  -e "POSTGRES_PASSWORD=${TEMP_PG_PASS}" \
  -e "POSTGRES_DB=${TEMP_PG_DB}" \
  "${POSTGRES_IMAGE}" >/dev/null

echo "[restore-test] Waiting for PostgreSQL readiness..."
READY=0
for _ in $(seq 1 30); do
  if docker exec "${TEMP_PG_CONTAINER}" pg_isready -U "${TEMP_PG_USER}" -d "${TEMP_PG_DB}" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

if [[ "${READY}" -ne 1 ]]; then
  echo "[restore-test] ERROR: Ephemeral PostgreSQL container failed to become ready" >&2
  exit 1
fi

echo "[restore-test] Restoring $(basename "${DB_DUMP_PATH}")..."
docker exec -i "${TEMP_PG_CONTAINER}" pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  -U "${TEMP_PG_USER}" \
  -d "${TEMP_PG_DB}" < "${DB_DUMP_PATH}"

TABLE_COUNT="$(docker exec "${TEMP_PG_CONTAINER}" psql -U "${TEMP_PG_USER}" -d "${TEMP_PG_DB}" -Atc \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';")"

if [[ -z "${TABLE_COUNT}" || "${TABLE_COUNT}" -lt 1 ]]; then
  echo "[restore-test] ERROR: Restored database has no tables in public schema" >&2
  exit 1
fi

echo "[restore-test] Verified ${TABLE_COUNT} restored tables in public schema."

echo "[restore-test] Checking key domain table row counts (if present)..."
docker exec "${TEMP_PG_CONTAINER}" psql -U "${TEMP_PG_USER}" -d "${TEMP_PG_DB}" -c \
  "SELECT tablename, (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS row_count FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;"

TEMP_EXTRACT_DIR="$(mktemp -d)"
echo "[restore-test] Extracting $(basename "${UPLOADS_ARCHIVE_PATH}") into ${TEMP_EXTRACT_DIR}..."
tar -xzf "${UPLOADS_ARCHIVE_PATH}" -C "${TEMP_EXTRACT_DIR}"

if [[ ! -d "${TEMP_EXTRACT_DIR}/uploads" ]]; then
  echo "[restore-test] ERROR: Extracted archive missing 'uploads/' root directory" >&2
  exit 1
fi

FILE_COUNT="$(find "${TEMP_EXTRACT_DIR}/uploads" -type f | wc -l | tr -d ' ')"
echo "[restore-test] Verified uploads restore (${FILE_COUNT} files extracted)."
echo "[restore-test] PASS: Clean restore verification succeeded for ${SNAPSHOT_DIR}"
